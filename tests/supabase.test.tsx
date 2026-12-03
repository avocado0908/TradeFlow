import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { calculate } from "../src/pdf/calculate";
import {
  undoInvoicePayment,
  paidCents,
  documentStatus,
  documentBalance,
} from "../src/lib/model";
import { parseCloudSnapshot } from "./support/legacy-supabase-repository";
import type { Workspace, BusinessDocument } from "../src/lib/model";
const admin = "10000000-0000-0000-0000-000000000001";
const staff = "10000000-0000-0000-0000-000000000002";
const outsider = "10000000-0000-0000-0000-000000000003";
const wid = "00000000-0000-0000-0000-000000000001";
type Snapshot = { workspace: Workspace; revision: number; role: string };
test("Supabase migration and transactional security rules run against PostgreSQL", async (t) => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
    );
    const migration = await readFile(
      new URL(
        "../supabase/migrations/202611110001_shared_workspace.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.exec(migration);
    await db.exec(
      `insert into auth.users values('${admin}'),('${staff}'),('${outsider}');insert into public.jp_staff values('${admin}','${wid}','admin',true),('${staff}','${wid}','staff',true);`,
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
    const save = async (
      state: Workspace,
      revision: number,
      request = randomUUID(),
      importing = false,
    ) =>
      (
        await db.query<{ result: Snapshot }>(
          "select public.jp_save_workspace($1::jsonb,$2::bigint,$3::uuid,$4::boolean) result",
          [JSON.stringify(state), revision, request, importing],
        )
      ).rows[0].result;
    await t.test(
      "anonymous and unregistered users cannot read or write records",
      async () => {
        await db.exec("set role anon");
        await assert.rejects(load(), /permission denied/);
        await assert.rejects(
          db.query("select * from public.jp_customers"),
          /permission denied/,
        );
        await identity(outsider);
        await assert.rejects(load(), /not been enrolled/);
        assert.equal(
          (await db.query("select * from public.jp_customers")).rows.length,
          0,
        );
      },
    );
    await identity(admin);
    let current = await load();
    assert.equal(current.workspace.demo, false);
    assert.equal(current.workspace.documents.length, 0);
    const customer = {
      id: "customer-test",
      name: "Database Test",
      company: "",
      email: "test@example.test",
      phone: "",
      billingAddress: "",
      siteAddress: "",
      notes: "",
    };
    const doc: BusinessDocument = {
      id: "invoice-test",
      kind: "invoice",
      status: "draft",
      data: {
        number: "INV-CLIENT-NUMBER",
        date: "2026-11-11",
        customer: { name: customer.name },
        pricingMode: "exclusive",
        items: [
          {
            description: "Glass",
            optionSelections: [
              {
                groupId: "frame",
                choiceId: "black",
                name: "Frame colour",
                value: "Black",
              },
              {
                groupId: "glass",
                choiceId: "clear",
                name: "Glass",
                value: "Clear",
              },
            ],
            quantity: "2",
            unitPriceCents: 120000,
            discount: { type: "percentage", value: 10 },
          },
        ],
        discount: { type: "percentage", value: 5 },
      },
      business: current.workspace.business,
      payments: [],
      createdAt: "2026-11-11T00:00:00Z",
    };
    await t.test(
      "customer, invoice, numbering and money are committed atomically",
      async () => {
        current = await save(
          { ...current.workspace, customers: [customer], documents: [doc] },
          current.revision,
        );
        const stored = current.workspace.documents[0];
        assert.equal(stored.data.number, "INV-0001");
        assert.deepEqual(
          stored.data.items[0].optionSelections,
          doc.data.items[0].optionSelections,
        );
        assert.equal(stored.data.savedTotals!.totalCents, 235980);
        assert.equal(stored.data.savedTotals!.gstCents, 30780);
        assert.equal(current.workspace.customers[0].name, customer.name);
        assert.equal(current.workspace.counters.invoice, 2);
        assert.equal(calculate(stored.data).totalCents, 235980);
      },
    );
    await t.test(
      "stale saves and direct table writes are rejected",
      async () => {
        await assert.rejects(save(current.workspace, 0), /another device/);
        await assert.rejects(
          db.query("update public.jp_invoices set status='cancelled'"),
          /permission denied/,
        );
        await assert.rejects(
          db.query("insert into public.jp_staff values($1,$2,'admin',true)", [
            outsider,
            wid,
          ]),
          /permission denied/,
        );
      },
    );
    await t.test(
      "staff can save customers but cannot change business banking settings",
      async () => {
        await identity(staff);
        let snapshot = await load();
        await assert.rejects(
          save(
            {
              ...snapshot.workspace,
              business: {
                ...snapshot.workspace.business,
                accountNumber: "fake-account",
              },
            },
            snapshot.revision,
          ),
          /Only admins/,
        );
        snapshot = await save(
          {
            ...snapshot.workspace,
            customers: snapshot.workspace.customers.map((c) => ({
              ...c,
              notes: "Staff update",
            })),
          },
          snapshot.revision,
        );
        assert.equal(snapshot.workspace.customers[0].notes, "Staff update");
        current = snapshot;
      },
    );
    await t.test(
      "issued snapshots are immutable and payment history is append-only",
      async () => {
        current = await save(
          {
            ...current.workspace,
            documents: current.workspace.documents.map((d) => ({
              ...d,
              status: "sent",
            })),
          },
          current.revision,
        );
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: current.workspace.documents.map((d) => ({
                ...d,
                data: { ...d.data, notes: "Changed after issue" },
              })),
            },
            current.revision,
          ),
          /Issued document/,
        );
        const state = {
          ...current.workspace,
          documents: current.workspace.documents.map((d) => ({
            ...d,
            payments: [
              {
                id: "payment-1",
                date: "2026-11-11",
                amountCents: 50000,
                reference: "Test payment",
              },
            ],
          })),
        };
        const request = randomUUID();
        const before = current.revision;
        current = await save(state, before, request);
        assert.equal(current.workspace.documents[0].payments.length, 1);
        assert.equal(
          current.workspace.documents[0].data.amountPaidCents,
          50000,
        );
        const repeated = await save(state, before, request);
        assert.equal(repeated.revision, current.revision);
        assert.equal(repeated.workspace.documents[0].payments.length, 1);
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: current.workspace.documents.map((d) => ({
                ...d,
                payments: [],
              })),
            },
            current.revision,
          ),
          /history cannot be removed/,
        );
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: current.workspace.documents.map((d) => ({
                ...d,
                payments: d.payments.map((p) => ({ ...p, amountCents: 60000 })),
              })),
            },
            current.revision,
          ),
          /cannot be edited/,
        );
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: current.workspace.documents.map((d) => ({
                ...d,
                payments: [
                  ...d.payments,
                  {
                    id: "overpayment",
                    date: "2026-11-11",
                    amountCents: 999999,
                    reference: "",
                  },
                ],
              })),
            },
            current.revision,
          ),
          /exceed invoice total/,
        );
        const reloaded = await load();
        assert.equal(reloaded.revision, current.revision);
        assert.equal(reloaded.workspace.documents[0].payments.length, 1);
      },
    );
    await t.test(
      "a mistaken payment is zeroed without deleting receipts or editing other payment details",
      async () => {
        const invoiceBeforeUpgrade = current.workspace.documents[0];
        const total = calculate(invoiceBeforeUpgrade.data).totalCents;
        const finalPayment = {
          id: "mistaken-final",
          date: "2026-11-11",
          amountCents: total - paidCents(invoiceBeforeUpgrade),
          reference: "Mistaken final payment",
        };
        current = await save(
          {
            ...current.workspace,
            documents: [
              {
                ...invoiceBeforeUpgrade,
                payments: [...invoiceBeforeUpgrade.payments, finalPayment],
              },
            ],
          },
          current.revision,
        );
        const paid = current.workspace.documents[0];
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: [undoInvoicePayment(paid, finalPayment.id)],
            },
            current.revision,
          ),
          /Recorded payments cannot be edited/,
        );
        await db.exec("reset role");
        const migration = await readFile(
          new URL(
            "../supabase/migrations/202611130001_undo_invoice_payments.sql",
            import.meta.url,
          ),
          "utf8",
        );
        await db.exec(migration);
        await db.exec(migration);
        await identity(staff);
        current = await load();
        assert.equal(
          parseCloudSnapshot(current).capabilities?.undoPaymentToZero,
          true,
        );
        const original = structuredClone(current.workspace.documents[0]);
        const corrected = undoInvoicePayment(original, finalPayment.id);
        const invalid = {
          ...corrected,
          payments: corrected.payments.map((payment) =>
            payment.originalAmountCents
              ? { ...payment, originalAmountCents: 1 }
              : payment,
          ),
        };
        await assert.rejects(
          save(
            { ...current.workspace, documents: [invalid] },
            current.revision,
          ),
          /cannot be edited/,
        );
        const state = { ...current.workspace, documents: [corrected] };
        const before = current.revision;
        const request = randomUUID();
        current = await save(state, before, request);
        const stored = parseCloudSnapshot(current).workspace.documents[0];
        assert.equal(documentStatus(stored), "partially paid");
        assert.equal(paidCents(stored), 50000);
        assert.equal(stored.data.amountPaidCents, 50000);
        assert.equal(documentBalance(stored), total - 50000);
        assert.equal(stored.payments.length, 2);
        assert.deepEqual(
          stored.payments.find((payment) => payment.id === "payment-1"),
          original.payments[0],
        );
        const zeroed = stored.payments.find(
          (payment) => payment.id === finalPayment.id,
        )!;
        assert.equal(zeroed.amountCents, 0);
        assert.equal(zeroed.originalAmountCents, finalPayment.amountCents);
        assert.ok(zeroed.undoneAt);
        assert.equal(zeroed.reference, finalPayment.reference);
        assert.equal(
          (await save(state, before, request)).workspace.documents[0].payments
            .length,
          2,
        );
        const changePayments = (payments: typeof stored.payments) => ({
          ...current.workspace,
          documents: [{ ...stored, payments }],
        });
        await assert.rejects(
          save(
            changePayments(
              stored.payments.filter(
                (payment) => payment.id !== finalPayment.id,
              ),
            ),
            current.revision,
          ),
          /history cannot be removed/,
        );
        await assert.rejects(
          save(
            changePayments(
              stored.payments.map((payment) =>
                payment.id === finalPayment.id
                  ? { ...payment, amountCents: finalPayment.amountCents }
                  : payment,
              ),
            ),
            current.revision,
          ),
          /cannot be edited/,
        );
        await assert.rejects(
          save(
            changePayments(
              stored.payments.map((payment) =>
                payment.id === finalPayment.id
                  ? { ...payment, originalAmountCents: 1 }
                  : payment,
              ),
            ),
            current.revision,
          ),
          /cannot be edited/,
        );
        await assert.rejects(
          save(
            changePayments(
              stored.payments.map((payment) =>
                payment.id === "payment-1"
                  ? { ...payment, reference: "Changed original" }
                  : payment,
              ),
            ),
            current.revision,
          ),
          /cannot be edited/,
        );
        await assert.rejects(
          save(
            changePayments([
              ...stored.payments,
              {
                id: "zero-without-original",
                date: "2026-11-11",
                amountCents: 0,
                reference: "",
              },
            ]),
            current.revision,
          ),
          /New payments must be positive/,
        );
        await assert.rejects(
          db.query("update public.jp_payments set amount_cents=0"),
          /permission denied/,
        );
        const nonePaid = undoInvoicePayment(stored, "payment-1");
        current = await save(
          { ...current.workspace, documents: [nonePaid] },
          current.revision,
        );
        assert.equal(current.workspace.documents[0].data.amountPaidCents, 0);
        assert.equal(documentStatus(current.workspace.documents[0]), "sent");
        const doc = current.workspace.documents[0];
        current = await save(
          {
            ...current.workspace,
            documents: [
              {
                ...doc,
                payments: [
                  ...doc.payments,
                  {
                    id: "correct-payment",
                    date: "2026-11-11",
                    amountCents: total,
                    reference: "Correct payment",
                  },
                ],
              },
            ],
          },
          current.revision,
        );
        assert.equal(documentStatus(current.workspace.documents[0]), "paid");
      },
    );
    await t.test(
      "quotations persist separately and conversion links one draft invoice",
      async () => {
        const quote: BusinessDocument = {
          ...doc,
          id: "quote-test",
          kind: "quotation",
          data: { ...doc.data, number: "QUO-CLIENT" },
          payments: [],
        };
        current = await save(
          {
            ...current.workspace,
            documents: [...current.workspace.documents, quote],
          },
          current.revision,
        );
        const quoteRow = current.workspace.documents.find(
          (d) => d.kind === "quotation",
        )!;
        assert.equal(quoteRow.data.number, "QUO-0001");
        const invoice = {
          ...quoteRow,
          id: "converted-test",
          kind: "invoice" as const,
          sourceQuotationId: quoteRow.id,
        };
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: [...current.workspace.documents, invoice],
            },
            current.revision,
          ),
          /Accept the source quotation/,
        );
        current = await save(
          {
            ...current.workspace,
            documents: current.workspace.documents.map((d) =>
              d.id === quoteRow.id ? { ...d, status: "sent" } : d,
            ),
          },
          current.revision,
        );
        current = await save(
          {
            ...current.workspace,
            documents: current.workspace.documents.map((d) =>
              d.id === quoteRow.id ? { ...d, status: "accepted" } : d,
            ),
          },
          current.revision,
        );
        current = await save(
          {
            ...current.workspace,
            documents: [...current.workspace.documents, invoice],
          },
          current.revision,
        );
        assert.equal(
          current.workspace.documents.find((d) => d.id === quoteRow.id)!.status,
          "accepted",
        );
        assert.equal(
          current.workspace.documents.find((d) => d.id === invoice.id)!
            .sourceQuotationId,
          quoteRow.id,
        );
        await assert.rejects(
          save(
            {
              ...current.workspace,
              documents: [
                ...current.workspace.documents,
                { ...invoice, id: "second-conversion" },
              ],
            },
            current.revision,
          ),
          /unique constraint/,
        );
      },
    );
    await t.test(
      "cloud records cannot be wiped by reset or imported over existing data",
      async () => {
        await identity(admin);
        current = await load();
        await assert.rejects(
          save({ ...current.workspace, documents: [] }, current.revision),
          /cannot be removed/,
        );
        await assert.rejects(
          save(current.workspace, current.revision, randomUUID(), true),
          /empty cloud workspace/,
        );
      },
    );
  } finally {
    await db.close();
  }
});
