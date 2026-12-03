import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { createWorkspace } from "../src/lib/demo-data";
import {
  removeDraftQuotation,
  removeDraftDocument,
  type Workspace,
  type BusinessDocument,
} from "../src/lib/model";

function draft(
  id: string,
  kind: "quotation" | "invoice" = "quotation",
): BusinessDocument {
  return {
    id,
    kind,
    status: "draft",
    data: {
      number: "",
      date: "2026-11-13",
      customer: { name: "Test Customer" },
      siteAddress: "10 Example Street",
      items: [{ description: "Glass", quantity: "1", unitPriceCents: 10000 }],
      pricingMode: "exempt",
    },
    business: createWorkspace().business,
    payments: [],
    createdAt: "2026-11-13T00:00:00Z",
  };
}

test("local deletion removes only a draft quotation while keeping customers, invoices and numbering", () => {
  const workspace = createWorkspace();
  const quotation = draft("delete-me");
  workspace.documents.push(quotation);
  const original = structuredClone(workspace);
  const result = removeDraftQuotation(workspace, quotation.id);
  assert.equal(result.documents.length, workspace.documents.length - 1);
  assert.ok(!result.documents.some((document) => document.id === quotation.id));
  assert.deepEqual(result.customers, workspace.customers);
  assert.deepEqual(result.counters, workspace.counters);
  assert.deepEqual(workspace, original);
  for (const status of ["sent", "accepted", "rejected", "cancelled"] as const)
    assert.throws(
      () =>
        removeDraftQuotation(
          { ...workspace, documents: [{ ...quotation, status }] },
          quotation.id,
        ),
      /Only draft quotations/,
    );
  assert.throws(
    () =>
      removeDraftQuotation(
        { ...workspace, documents: [draft("invoice", "invoice")] },
        "invoice",
      ),
    /Only draft quotations/,
  );
  assert.throws(
    () => removeDraftQuotation(workspace, "missing"),
    /Only draft quotations/,
  );
  assert.throws(
    () =>
      removeDraftQuotation(
        {
          ...workspace,
          documents: [
            ...workspace.documents,
            { ...draft("linked", "invoice"), sourceQuotationId: quotation.id },
          ],
        },
        quotation.id,
      ),
    /linked to an invoice/,
  );
});

test("cloud draft deletion is authenticated, revision checked and independent of payment migrations", async () => {
  const db = new PGlite();
  const staff = "10000000-0000-0000-0000-000000000001";
  const outsider = "10000000-0000-0000-0000-000000000002";
  const wid = "00000000-0000-0000-0000-000000000001";
  type Snapshot = { workspace: Workspace; revision: number };
  try {
    await db.exec(
      `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
    );
    for (const file of [
      "202611110001_shared_workspace.sql",
      "202611130002_delete_draft_quotations.sql",
      "202611130002_delete_draft_quotations.sql",
      "202611130003_delete_draft_invoices.sql",
      "202611130003_delete_draft_invoices.sql",
    ])
      await db.exec(
        await readFile(
          new URL(`../supabase/migrations/${file}`, import.meta.url),
          "utf8",
        ),
      );
    await db.exec(
      `insert into auth.users values('${staff}'),('${outsider}'); insert into public.jp_staff values('${staff}','${wid}','staff',true);`,
    );
    const identity = async (id: string) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.exec("set role authenticated");
    };
    const load = async () =>
      (
        await db.query<{ result: Snapshot }>(
          "select public.jp_load_workspace() result",
        )
      ).rows[0].result;
    const save = async (state: Workspace, revision: number) =>
      (
        await db.query<{ result: Snapshot }>(
          "select public.jp_save_workspace($1::jsonb,$2::bigint,$3::uuid,false) result",
          [JSON.stringify(state), revision, randomUUID()],
        )
      ).rows[0].result;
    const remove = async (
      id: string,
      revision: number,
      requestId = randomUUID(),
    ) =>
      (
        await db.query<{ result: Snapshot }>(
          "select public.jp_delete_draft_quotation($1::text,$2::bigint,$3::uuid) result",
          [id, revision, requestId],
        )
      ).rows[0].result;
    const removeInvoice = async (
      id: string,
      revision: number,
      requestId = randomUUID(),
    ) =>
      (
        await db.query<{ result: Snapshot }>(
          "select public.jp_delete_draft_invoice($1::text,$2::bigint,$3::uuid) result",
          [id, revision, requestId],
        )
      ).rows[0].result;
    await db.exec("set role anon");
    await assert.rejects(remove("draft-one", 0), /permission denied/);
    await assert.rejects(removeInvoice("invoice-one", 0), /permission denied/);
    await identity(outsider);
    await assert.rejects(remove("draft-one", 0), /Staff access required/);
    await assert.rejects(
      removeInvoice("invoice-one", 0),
      /Staff access required/,
    );
    await identity(staff);
    let current = await load();
    current = await save(
      {
        ...current.workspace,
        documents: [
          draft("draft-one"),
          draft("draft-two"),
          draft("invoice-one", "invoice"),
        ],
      },
      current.revision,
    );
    const counters = { ...current.workspace.counters };
    await assert.rejects(
      remove("draft-one", current.revision - 1),
      /another device/,
    );
    const request = randomUUID();
    const before = current.revision;
    current = await remove("draft-one", before, request);
    assert.equal(current.revision, before + 1);
    assert.deepEqual(current.workspace.counters, counters);
    assert.deepEqual(
      current.workspace.documents.map((document) => document.id).sort(),
      ["draft-two", "invoice-one"],
    );
    assert.equal(
      (await remove("draft-one", before, request)).revision,
      current.revision,
      "Retry must not perform a second deletion.",
    );
    await assert.rejects(
      remove("draft-two", current.revision, request),
      /Request ID already used/,
    );
    await assert.rejects(
      remove("invoice-one", current.revision),
      /Only draft quotations/,
    );
    await assert.rejects(
      db.query("delete from public.jp_quotations"),
      /permission denied/,
    );
    const oldRevision = current.revision;
    current = await save(
      {
        ...current.workspace,
        documents: current.workspace.documents.map((document) =>
          document.id === "draft-two"
            ? { ...document, status: "sent" }
            : document,
        ),
      },
      current.revision,
    );
    await assert.rejects(remove("draft-two", oldRevision), /another device/);
    await assert.rejects(
      remove("draft-two", current.revision),
      /Only draft quotations/,
    );
    assert.equal((await load()).workspace.documents.length, 2);
    current = await save(
      {
        ...current.workspace,
        documents: current.workspace.documents.map((document) =>
          document.id === "draft-two"
            ? { ...document, status: "accepted" }
            : document.id === "invoice-one"
              ? { ...document, status: "sent" }
              : document,
        ),
      },
      current.revision,
    );
    await assert.rejects(
      removeInvoice("invoice-one", current.revision),
      /Only draft invoices/,
    );
    await assert.rejects(
      db.query("delete from public.jp_invoices"),
      /permission denied/,
    );
    const linkedDraft = {
      ...draft("converted-draft", "invoice"),
      sourceQuotationId: "draft-two",
    };
    current = await save(
      {
        ...current.workspace,
        documents: [...current.workspace.documents, linkedDraft],
      },
      current.revision,
    );
    const invoiceCounters = { ...current.workspace.counters };
    const invoiceRequest = randomUUID();
    const invoiceBefore = current.revision;
    await assert.rejects(
      removeInvoice(linkedDraft.id, invoiceBefore - 1),
      /another device/,
    );
    current = await removeInvoice(
      linkedDraft.id,
      invoiceBefore,
      invoiceRequest,
    );
    assert.ok(
      !current.workspace.documents.some(
        (document) => document.id === linkedDraft.id,
      ),
    );
    assert.equal(
      current.workspace.documents.find(
        (document) => document.id === "draft-two",
      )!.status,
      "accepted",
      "The source quotation is retained.",
    );
    assert.deepEqual(current.workspace.counters, invoiceCounters);
    assert.equal(
      (await removeInvoice(linkedDraft.id, invoiceBefore, invoiceRequest))
        .revision,
      current.revision,
    );
    await assert.rejects(
      removeInvoice("draft-two", current.revision),
      /Only draft invoices/,
    );
    await db.exec("reset role");
    const audits = await db.query<{ count: string }>(
      "select count(*)::text count from public.jp_audit_logs where action like 'draft_quotation_deleted:%'",
    );
    assert.equal(audits.rows[0].count, "1");
  } finally {
    await db.close();
  }
});

test("local draft invoice deletion keeps its source quotation, customers and counters", () => {
  const workspace = createWorkspace();
  const invoice = {
    ...draft("invoice-to-delete", "invoice"),
    sourceQuotationId: workspace.documents[3].id,
  };
  workspace.documents.push(invoice);
  const original = structuredClone(workspace);
  const result = removeDraftDocument(workspace, invoice.id, "invoice");
  assert.ok(!result.documents.some((document) => document.id === invoice.id));
  assert.deepEqual(
    result.documents.find(
      (document) => document.id === invoice.sourceQuotationId,
    ),
    workspace.documents[3],
  );
  assert.deepEqual(result.customers, workspace.customers);
  assert.deepEqual(result.counters, workspace.counters);
  assert.deepEqual(workspace, original);
  for (const status of ["sent", "cancelled"] as const)
    assert.throws(
      () =>
        removeDraftDocument(
          { ...workspace, documents: [{ ...invoice, status }] },
          invoice.id,
          "invoice",
        ),
      /Only draft invoices/,
    );
  assert.throws(
    () =>
      removeDraftDocument(
        {
          ...workspace,
          documents: [
            {
              ...invoice,
              payments: [
                {
                  id: "payment",
                  amountCents: 0,
                  date: "2026-11-13",
                  reference: "Prior payment history",
                },
              ],
            },
          ],
        },
        invoice.id,
        "invoice",
      ),
    /without payment history/,
  );
});
