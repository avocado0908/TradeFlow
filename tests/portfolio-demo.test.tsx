import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorkspace } from "../src/lib/demo-data";
import {
  clearDemoDrafts,
  documentDraftKey,
  workspaceKey,
} from "../src/lib/demo-storage";
import { parseDemoWorkspace, saveDraft } from "../src/lib/demo-workspace";
import { scheduledInstallations } from "../src/lib/installations";
import {
  documentBalance,
  documentMatchesCustomer,
  documentStatus,
  documentTotal,
  paidCents,
  type BusinessDocument,
} from "../src/lib/model";

test("fictional workspace records survive validation, with reconciled totals and linked bookings", () => {
  const workspace = createWorkspace();
  assert.deepEqual(
    parseDemoWorkspace(JSON.stringify(workspace)),
    JSON.parse(JSON.stringify(workspace)),
  );
  assert.equal(workspace.customers.length, 10);
  assert.equal(workspace.catalog.length, 15);
  const quotes = workspace.documents.filter((doc) => doc.kind === "quotation");
  const invoices = workspace.documents.filter((doc) => doc.kind === "invoice");
  assert.equal(quotes.length, 12);
  assert.equal(invoices.length, 15);
  assert.equal(invoices.flatMap((doc) => doc.payments).length, 10);
  assert.equal(scheduledInstallations(workspace.documents).length, 8);
  assert.ok(invoices.some((doc) => documentStatus(doc) === "paid"));
  assert.ok(invoices.some((doc) => documentStatus(doc) === "partially paid"));
  assert.ok(invoices.some((doc) => documentStatus(doc) === "overdue"));
  assert.equal(
    new Set(workspace.documents.map((doc) => doc.data.number)).size,
    27,
  );
  for (const invoice of invoices) {
    assert.equal(
      documentBalance(invoice) + paidCents(invoice),
      documentTotal(invoice),
    );
    assert.equal(invoice.data.amountPaidCents, paidCents(invoice));
    assert.ok(
      invoice.payments.every((payment) => payment.date >= invoice.data.date),
    );
    if (invoice.sourceQuotationId) {
      const source = quotes.find(
        (quote) => quote.id === invoice.sourceQuotationId,
      );
      assert.equal(source?.status, "accepted");
      assert.equal(source?.customerId, invoice.customerId);
      assert.deepEqual(source.data.items, invoice.data.items);
    }
    const customer = workspace.customers.find(
      (customer) => customer.id === invoice.customerId,
    )!;
    assert.ok(
      documentMatchesCustomer(invoice, {
        ...customer,
        name: "Renamed Customer",
      }),
    );
  }
});

test("older browser records show TradeFlow while retaining custom details and totals", () => {
  const workspace = createWorkspace();
  workspace.business.companyName = "Custom Glazing Business";
  workspace.business.footerName = "JP Glass Manager Demo";
  workspace.documents[0].business.companyName = "JP Glass Portfolio Demo";
  workspace.documents[0].business.email = "office@jpglass.example.test";
  workspace.documents[0].data.notes =
    "Fictional sample document for exploring JP Glass Manager.";
  const parsed = parseDemoWorkspace(JSON.stringify(workspace));
  assert.equal(parsed.business.companyName, "Custom Glazing Business");
  assert.equal(parsed.business.footerName, "TradeFlow Demo");
  assert.equal(
    parsed.documents[0].business.companyName,
    "TradeFlow Portfolio Demo",
  );
  assert.equal(
    parsed.documents[0].business.email,
    "office@tradeflow.example.test",
  );
  assert.equal(
    parsed.documents[0].data.notes,
    "Fictional sample document for exploring TradeFlow.",
  );
  assert.deepEqual(
    parsed.documents[0].data.savedTotals,
    workspace.documents[0].data.savedTotals,
  );
});

test("demo validation rejects invalid versions, duplicate numbers and broken document data", () => {
  const workspace = createWorkspace();
  assert.throws(() => parseDemoWorkspace("invalid JSON"));
  assert.throws(() =>
    parseDemoWorkspace(JSON.stringify({ ...workspace, version: 2 })),
  );
  workspace.documents.push({ ...workspace.documents[0], id: "different-id" });
  assert.throws(
    () => parseDemoWorkspace(JSON.stringify(workspace)),
    /duplicate/i,
  );
  workspace.documents.pop();
  workspace.documents[0].data.items = [];
  assert.throws(() => parseDemoWorkspace(JSON.stringify(workspace)));
});

test("draft allocation prevents repeat quotation conversions and preserves issued documents", () => {
  const workspace = createWorkspace();
  const source = workspace.documents.find(
    (doc) =>
      doc.kind === "quotation" &&
      doc.status === "accepted" &&
      !workspace.documents.some(
        (invoice) => invoice.sourceQuotationId === doc.id,
      ),
  )!;
  const draft: BusinessDocument = {
    ...source,
    id: "generated-invoice",
    kind: "invoice",
    status: "draft",
    sourceQuotationId: source.id,
    data: { ...source.data, number: "", validUntil: undefined },
  };
  assert.equal(
    saveDraft(workspace, draft).documents[0].data.number,
    "INV-1016",
  );
  const saved = saveDraft(workspace, draft);
  assert.equal(saved.counters.invoice, 1017);
  assert.throws(
    () => saveDraft(saved, { ...draft, id: "repeated-invoice" }),
    /already exists/,
  );
  assert.throws(() => saveDraft(saved, workspace.documents[0]), /only drafts/i);
});

test("reset invalidates all prior draft keys and clears only demo session drafts", () => {
  const first = documentDraftKey(undefined, "invoice");
  const second = documentDraftKey("first-reset", "quotation", "quotation-1");
  const unrelated = ["jpglass-editor-invoice-new", workspaceKey, "unrelated"];
  const entries = new Set([first, second, ...unrelated]);
  clearDemoDrafts({
    length: entries.size,
    key: (index) => [...entries][index],
    removeItem: (key) => entries.delete(key),
  });
  assert.deepEqual([...entries], unrelated);
  assert.notEqual(first, documentDraftKey("new-epoch", "invoice"));
});
