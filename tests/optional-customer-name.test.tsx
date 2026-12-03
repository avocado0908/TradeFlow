import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { createWorkspace } from "../src/lib/demo-data";
import {
  documentMatchesCustomer,
  type BusinessDocument,
} from "../src/lib/model";
import { editorSchema, pdfRequestSchema } from "../src/lib/validation";
import { parseCloudSnapshot } from "./support/legacy-supabase-repository";
import { generatePDF } from "../src/pdf/render";

test("blank customer names pass form and PDF validation while site addresses remain required", async () => {
  assert.equal(editorSchema.shape.customerName.parse("  "), "");
  assert.equal(
    editorSchema.shape.customerName.safeParse("x".repeat(101)).success,
    false,
  );
  assert.equal(editorSchema.shape.siteAddress.safeParse("").success, false);
  const workspace = createWorkspace();
  for (const kind of ["invoice", "quotation"] as const) {
    const doc = structuredClone(
      workspace.documents.find((d) => d.kind === kind)!,
    );
    doc.data.customer.name = "";
    doc.data.customer.company = "";
    pdfRequestSchema.parse({ kind, data: doc.data, business: doc.business });
    const result = await generatePDF(kind, doc.data, doc.business);
    assert.equal(result.buffer.subarray(0, 4).toString(), "%PDF");
  }
  const customer = {
    ...workspace.customers[0],
    name: "",
    company: "",
    email: "",
    phone: "",
    siteAddress: "",
  };
  const doc = {
    ...workspace.documents[0],
    customerId: undefined,
    data: { ...workspace.documents[0].data, customer: { name: "" } },
  };
  assert.equal(documentMatchesCustomer(doc, customer), false);
  assert.equal(
    documentMatchesCustomer(
      { ...doc, data: { ...doc.data, siteAddress: "10 Example Street" } },
      { ...customer, siteAddress: "10 Example Street" },
    ),
    true,
  );
});

test("optional-name migration saves and reloads unnamed customers, quotations and invoices", async () => {
  for (const withPayments of [false, true]) {
    const db = new PGlite();
    try {
      await db.exec(
        `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
      );
      const files = [
        "202611110001_shared_workspace.sql",
        ...(withPayments ? ["202611130001_undo_invoice_payments.sql"] : []),
        "202611130004_optional_customer_names.sql",
        "202611130004_optional_customer_names.sql",
      ];
      for (const file of files)
        await db.exec(
          await readFile(
            new URL(`../supabase/migrations/${file}`, import.meta.url),
            "utf8",
          ),
        );
      const actor = randomUUID();
      await db.exec(
        `insert into auth.users values('${actor}'); insert into public.jp_staff values('${actor}','00000000-0000-0000-0000-000000000001','admin',true);`,
      );
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        actor,
      ]);
      await db.exec("set role authenticated");
      const workspace = createWorkspace(true);
      workspace.customers = [
        {
          id: "unnamed",
          name: "",
          company: "",
          email: "",
          phone: "",
          billingAddress: "",
          siteAddress: "10 Example Street",
          notes: "",
        },
      ];
      workspace.documents = (["invoice", "quotation"] as const).map(
        (kind): BusinessDocument => ({
          id: kind,
          kind,
          status: "draft",
          payments: [],
          createdAt: "2026-11-13T00:00:00Z",
          business: workspace.business,
          data: {
            number: "",
            date: "2026-11-13",
            customer: { name: "" },
            siteAddress: "10 Example Street",
            pricingMode: "inclusive",
            items: [
              { description: "Glass", quantity: "1", unitPriceCents: 11500 },
            ],
          },
        }),
      );
      const saved = await db.query<{ result: unknown }>(
        "select public.jp_save_workspace($1::jsonb,0,$2::uuid,false) result",
        [JSON.stringify(workspace), randomUUID()],
      );
      const loaded = parseCloudSnapshot(saved.rows[0].result);
      assert.equal(loaded.workspace.customers[0].name, "");
      assert.equal(loaded.workspace.documents.length, 2);
      for (const doc of loaded.workspace.documents)
        assert.equal(doc.data.customer.name, "");
      const invalid = structuredClone(loaded.workspace);
      invalid.customers[0].name = "x".repeat(101);
      await assert.rejects(
        db.query(
          "select public.jp_save_workspace($1::jsonb,$2::bigint,$3::uuid,false)",
          [JSON.stringify(invalid), loaded.revision, randomUUID()],
        ),
        /Invalid customer details/,
      );
    } finally {
      await db.close();
    }
  }
});
