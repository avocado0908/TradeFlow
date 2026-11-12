import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorkspace } from "../src/lib/demo";
import {
  documentStatus,
  documentBalance,
  documentTotal,
  offsetDate,
} from "../src/lib/model";
import {
  itemFormSchema,
  editorSchema,
  dataFromForm,
  toCents,
  pdfRequestSchema,
} from "../src/lib/validation";
import { calculate } from "../src/pdf/calculate";

test("demo and empty-start workspaces are explicit and independent", () => {
  const demo = createWorkspace();
  const empty = createWorkspace(true);
  assert.equal(demo.demo, true);
  assert.equal(demo.documents.length, 6);
  assert.equal(empty.demo, false);
  assert.equal(empty.documents.length, 0);
  assert.equal(empty.customers.length, 0);
  demo.business.companyName = "Changed";
  assert.notEqual(createWorkspace().business.companyName, "Changed");
});
test("overdue, paid and accepted statuses follow document and payment data", () => {
  const workspace = createWorkspace();
  assert.equal(documentStatus(workspace.documents[2]), "overdue");
  assert.equal(documentStatus(workspace.documents[4]), "paid");
  assert.equal(documentBalance(workspace.documents[4]), 0);
  assert.equal(documentStatus(workspace.documents[3]), "accepted");
  const doc = structuredClone(workspace.documents[0]);
  doc.payments = [
    {
      id: "payment",
      date: offsetDate(0),
      amountCents: 50000,
      reference: "Test",
    },
  ];
  assert.equal(documentStatus(doc), "partially paid");
  assert.equal(documentBalance(doc), documentTotal(doc) - 50000);
});
test("decimal form amounts become precise integer cents", () => {
  assert.equal(toCents("0.29"), 29);
  assert.equal(toCents("1200.50"), 120050);
  assert.equal(toCents("19.99"), 1999);
});
test("item validation handles invalid decimals and excessive discounts without throwing", () => {
  const item = {
    description: "Glass",
    quantity: "1",
    unit: "m",
    unitPrice: "1200",
    discountType: "percentage",
    discountValue: "10",
  };
  assert.equal(itemFormSchema.safeParse(item).success, true);
  assert.equal(
    itemFormSchema.safeParse({ ...item, unitPrice: "abc" }).success,
    false,
  );
  assert.equal(
    itemFormSchema.safeParse({ ...item, discountValue: "101" }).success,
    false,
  );
  assert.equal(
    itemFormSchema.safeParse({
      ...item,
      discountType: "fixed",
      discountValue: "1201",
    }).success,
    false,
  );
  assert.equal(
    itemFormSchema.safeParse({ ...item, unitPrice: "10.999" }).success,
    false,
  );
});
test("mobile form and PDF payload share authoritative financial totals", () => {
  const values = {
    customerName: "Test Customer",
    company: "",
    email: "test@example.test",
    phone: "",
    billingAddress: "",
    siteAddress: "  10 Example Street, Auckland  ",
    date: "2026-11-11",
    dueDate: "",
    projectTitle: "",
    items: [
      {
        description: "Glass",
        quantity: "2",
        unit: "",
        unitPrice: "1200",
        discountType: "percentage" as const,
        discountValue: "10",
      },
    ],
    pricingMode: "exclusive" as const,
    gstRate: "15",
    discountType: "percentage" as const,
    discountValue: "5",
    notes: "",
    terms: "",
    paymentReference: "",
    paymentInstructions: "",
  };
  assert.equal(editorSchema.safeParse(values).success, true);
  for (const siteAddress of ["", "   ", "\n\t", undefined]) {
    const parsed = editorSchema.safeParse({ ...values, siteAddress });
    assert.equal(
      parsed.success,
      false,
      "Installation address must be provided.",
    );
    if (!parsed.success)
      assert.ok(
        parsed.error.issues.some((issue) => issue.path[0] === "siteAddress"),
      );
  }
  assert.equal(
    editorSchema.parse(values).billingAddress,
    "",
    "Billing address remains optional.",
  );
  assert.equal(
    editorSchema.parse(values).siteAddress,
    "10 Example Street, Auckland",
  );
  const data = dataFromForm(values, "INV-TEST");
  const totals = calculate(data);
  assert.equal(totals.totalCents, 235980);
  assert.equal(totals.gstCents, 30780);
  const payload = {
    kind: "invoice",
    business: createWorkspace().business,
    data: { ...data, savedTotals: totals },
  };
  assert.equal(pdfRequestSchema.safeParse(payload).success, true);
  assert.equal(
    calculate(pdfRequestSchema.parse(payload).data).totalCents,
    235980,
  );
});
test("PDF payload rejects malformed dates, negative prices and empty items", () => {
  const workspace = createWorkspace();
  const doc = workspace.documents[0];
  const payload = { kind: doc.kind, data: doc.data, business: doc.business };
  assert.equal(pdfRequestSchema.safeParse(payload).success, true);
  assert.equal(
    pdfRequestSchema.safeParse({
      ...payload,
      data: { ...doc.data, date: "2026-02-30" },
    }).success,
    false,
  );
  assert.equal(
    pdfRequestSchema.safeParse({ ...payload, data: { ...doc.data, items: [] } })
      .success,
    false,
  );
  assert.equal(
    pdfRequestSchema.safeParse({
      ...payload,
      data: {
        ...doc.data,
        items: [{ ...doc.data.items[0], unitPriceCents: -1 }],
      },
    }).success,
    false,
  );
});

test("static record links preserve arbitrary device IDs without dynamic server routes", async () => {
  const { recordHref, customerHref } = await import("../src/lib/paths");
  assert.equal(
    recordHref("invoice", "local-123"),
    "/invoices/view/?id=local-123",
  );
  assert.equal(
    recordHref("quotation", "test id", true),
    "/quotations/edit/?id=test%20id",
  );
  assert.equal(customerHref("a/b"), "/customers/view/?id=a%2Fb");
});

test("portable PDF text measurement agrees with the reference Helvetica metrics", async () => {
  const { textWidth } = await import("../src/pdf/measure");
  const { default: PDFDocument } = await import("pdfkit");
  const doc = new PDFDocument({ autoFirstPage: false });
  for (const bold of [false, true]) {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(8.5);
    for (const text of [
      "JP GLASS BALUSTRADES LIMITED",
      "12-3136-0660749-00",
      "TOTAL INCLUDING GST",
      "AV To Water $2,359.80",
      "Customer – glass, 2 m²",
    ]) {
      assert.ok(
        Math.abs(textWidth(text, 8.5, bold) - doc.widthOfString(text)) <
          0.00001,
        text,
      );
    }
  }
});
