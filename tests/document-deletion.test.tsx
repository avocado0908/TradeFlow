import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createWorkspace } from "../src/lib/demo-data";
import {
  removeDocument,
  documentStatus,
  type BusinessDocument,
  type Kind,
  type Status,
} from "../src/lib/model";
import {
  deleteCloudDocument,
  parseCloudSnapshot,
} from "./support/legacy-supabase-repository";

function fixture(id: string, kind: Kind, status: Status): BusinessDocument {
  return {
    id,
    kind,
    status,
    business: createWorkspace(true).business,
    payments: [],
    createdAt: "2026-11-16T00:00:00Z",
    data: {
      number: `${kind === "invoice" ? "INV" : "QUO"}-${id}`,
      date: "2026-01-01",
      customer: { name: "Test Customer" },
      siteAddress: "10 Example Street",
      pricingMode: "exclusive",
      items: [{ description: "Glass", quantity: "1", unitPriceCents: 10000 }],
    },
  };
}

test("local deletion accepts every status and preserves linked invoices, customers and numbering", () => {
  for (const kind of ["invoice", "quotation"] as const)
    for (const status of [
      "draft",
      "sent",
      "accepted",
      "rejected",
      "cancelled",
    ] as const) {
      const workspace = createWorkspace(true),
        target = fixture("target", kind, status),
        linked = {
          ...fixture("linked", "invoice", "sent"),
          sourceQuotationId: "target",
          payments: [
            {
              id: "paid",
              date: "2026-11-16",
              amountCents: 11500,
              reference: "Paid",
            },
          ],
        };
      if (kind === "invoice")
        target.payments = [
          {
            id: "paid",
            date: "2026-11-16",
            amountCents: 11500,
            reference: "Paid",
          },
        ];
      workspace.documents = [target, linked];
      const original = structuredClone(workspace),
        result = removeDocument(workspace, "target", kind);
      assert.equal(result.documents.length, 1);
      assert.deepEqual(result.customers, workspace.customers);
      assert.deepEqual(result.counters, workspace.counters);
      assert.deepEqual(result.documents[0].payments, linked.payments);
      assert.deepEqual(result.documents[0].data, linked.data);
      if (kind === "quotation")
        assert.equal(result.documents[0].sourceQuotationId, undefined);
      assert.deepEqual(workspace, original);
    }
  assert.throws(
    () => removeDocument(createWorkspace(true), "missing", "invoice"),
    /Document not found/,
  );
});

test("cloud deletion retries safely and explains a missing migration", async () => {
  const requestId = randomUUID(),
    snapshot = { workspace: createWorkspace(true), revision: 1, role: "staff" };
  const calls: { name: string; args: unknown }[] = [];
  const client = {
    rpc: async (name: string, args: unknown) => {
      calls.push({ name, args });
      return calls.length === 1
        ? { data: null, error: { message: "Network error" } }
        : { data: snapshot, error: null };
    },
  } as unknown as SupabaseClient;
  assert.equal(
    (await deleteCloudDocument(client, "invoice", "invoice", 0, requestId))
      .revision,
    1,
  );
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0].name, "jp_delete_document");
  const missing = {
    rpc: async () => ({
      data: null,
      error: { code: "PGRST202", message: "Missing RPC" },
    }),
  } as unknown as SupabaseClient;
  await assert.rejects(
    deleteCloudDocument(missing, "invoice", "invoice", 0, requestId),
    /202611160001_delete_any_documents.sql/,
  );
});

test("PostgreSQL deletes any document status atomically and keeps workspace boundaries", async () => {
  for (const upgraded of [false, true]) {
    const db = new PGlite(),
      wid = "00000000-0000-0000-0000-000000000001",
      otherWid = randomUUID(),
      actor = randomUUID(),
      outsider = randomUUID();
    try {
      await db.exec(
        `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
      );
      for (const file of [
        "202611110001_shared_workspace.sql",
        ...(upgraded
          ? [
              "202611130001_undo_invoice_payments.sql",
              "202611140002_installation_calendar.sql",
            ]
          : []),
        "202611160001_delete_any_documents.sql",
        "202611160001_delete_any_documents.sql",
      ])
        await db.exec(
          await readFile(
            new URL(`../supabase/migrations/${file}`, import.meta.url),
            "utf8",
          ),
        );
      await db.exec(
        `insert into auth.users values('${actor}'),('${outsider}');insert into public.jp_workspaces(id) values('${otherWid}');insert into public.jp_staff values('${actor}','${wid}','staff',true);update public.jp_workspaces set next_invoice=100,next_quotation=100 where id='${wid}';`,
      );
      const quotes = ["draft", "sent", "accepted", "rejected", "cancelled"].map(
        (status, index) => fixture(`q${index}`, "quotation", status as Status),
      );
      quotes.push({
        ...fixture("expired", "quotation", "sent"),
        data: {
          ...fixture("expired", "quotation", "sent").data,
          validUntil: "2026-01-02",
        },
      });
      const invoices = [
        fixture("draft", "invoice", "draft"),
        fixture("unpaid", "invoice", "sent"),
        fixture("partial", "invoice", "sent"),
        fixture("paid", "invoice", "sent"),
        fixture("cancelled", "invoice", "cancelled"),
        {
          ...fixture("overdue", "invoice", "sent"),
          data: {
            ...fixture("overdue", "invoice", "sent").data,
            dueDate: "2026-01-02",
          },
        },
        fixture("linked", "invoice", "sent"),
      ];
      invoices[1].sourceQuotationId = "q1";
      invoices[6].sourceQuotationId = "q2";
      if (upgraded)
        invoices.push(
          fixture("reversed", "invoice", "sent"),
          fixture("zeroed", "invoice", "sent"),
        );
      for (const quote of quotes)
        await db.query(
          "insert into public.jp_quotations(workspace_id,id,number,status,data,business) values($1,$2,$3,$4,$5::jsonb,$6::jsonb)",
          [
            wid,
            quote.id,
            quote.data.number,
            quote.status,
            JSON.stringify(quote.data),
            JSON.stringify(quote.business),
          ],
        );
      for (const invoice of invoices)
        await db.query(
          "insert into public.jp_invoices(workspace_id,id,number,status,data,business,source_quotation_id) values($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7)",
          [
            wid,
            invoice.id,
            invoice.data.number,
            invoice.status,
            JSON.stringify(invoice.data),
            JSON.stringify(invoice.business),
            invoice.sourceQuotationId || null,
          ],
        );
      for (const [id, amount] of [
        ["paid", 11500],
        ["partial", 5000],
        ["linked", 11500],
      ] as const)
        await db.query(
          "insert into public.jp_payments(workspace_id,id,invoice_id,amount_cents,payment_date) values($1,$2,$3,$4,'2026-11-16')",
          [wid, `payment-${id}`, id, amount],
        );
      if (upgraded) {
        await db.query(
          "insert into public.jp_payments(workspace_id,id,invoice_id,amount_cents,payment_date) values($1,'original','reversed',5000,'2026-11-16')",
          [wid],
        );
        await db.query(
          "insert into public.jp_payments(workspace_id,id,invoice_id,amount_cents,payment_date,reverses_payment_id) values($1,'reversal','reversed',5000,'2026-11-16','original')",
          [wid],
        );
        await db.query(
          "insert into public.jp_payments(workspace_id,id,invoice_id,amount_cents,payment_date,original_amount_cents,undone_at) values($1,'zeroed','zeroed',0,'2026-11-16',5000,now())",
          [wid],
        );
        await db.exec(
          `update public.jp_invoices set installation_date='2026-11-20',installation_time='09:30' where workspace_id='${wid}';`,
        );
      }
      const other = fixture("other", "invoice", "sent");
      await db.query(
        "insert into public.jp_invoices(workspace_id,id,number,status,data,business) values($1,'other','INV-other','sent',$2::jsonb,$3::jsonb)",
        [otherWid, JSON.stringify(other.data), JSON.stringify(other.business)],
      );
      const identity = async (id: string) => {
        await db.exec("reset role");
        await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
          id,
        ]);
        await db.exec("set role authenticated");
      };
      const load = async () =>
        parseCloudSnapshot(
          (
            await db.query<{ result: unknown }>(
              "select public.jp_load_workspace() result",
            )
          ).rows[0].result,
        );
      const remove = async (
        id: string,
        kind: Kind,
        revision: number,
        requestId = randomUUID(),
      ) =>
        parseCloudSnapshot(
          (
            await db.query<{ result: unknown }>(
              "select public.jp_delete_document($1,$2,$3::bigint,$4::uuid) result",
              [id, kind, revision, requestId],
            )
          ).rows[0].result,
        );
      await db.exec("set role anon");
      await assert.rejects(remove("paid", "invoice", 0), /permission denied/);
      await identity(outsider);
      await assert.rejects(
        remove("paid", "invoice", 0),
        /Staff access required/,
      );
      await identity(actor);
      let current = await load();
      assert.equal(
        documentStatus(
          current.workspace.documents.find((doc) => doc.id === "paid")!,
        ),
        "paid",
      );
      const originalLinked = structuredClone(
        current.workspace.documents.find((doc) => doc.id === "linked")!,
      );
      const counters = structuredClone(current.workspace.counters);
      await assert.rejects(
        remove("other", "invoice", current.revision),
        /Invoice not found/,
      );
      await assert.rejects(
        remove("paid", "quotation", current.revision),
        /Quotation not found/,
      );
      for (const quote of quotes) {
        const revision = current.revision,
          requestId = randomUUID();
        current = await remove(quote.id, "quotation", revision, requestId);
        assert.equal(current.revision, revision + 1);
        assert.ok(
          !current.workspace.documents.some((doc) => doc.id === quote.id),
        );
        assert.equal(
          (await remove(quote.id, "quotation", revision, requestId)).revision,
          current.revision,
        );
        await assert.rejects(
          remove(quote.id, "invoice", current.revision, requestId),
          /Request ID already used/,
        );
      }
      const retained = current.workspace.documents.find(
        (doc) => doc.id === "linked",
      )!;
      assert.deepEqual(retained.data, originalLinked.data);
      assert.deepEqual(retained.payments, originalLinked.payments);
      assert.equal(retained.sourceQuotationId, undefined);
      for (const invoice of invoices) {
        const revision = current.revision;
        current = await remove(invoice.id, "invoice", revision);
        assert.ok(
          !current.workspace.documents.some((doc) => doc.id === invoice.id),
        );
        assert.equal(
          (
            await db.query(
              "select id from public.jp_payments where workspace_id=$1 and invoice_id=$2",
              [wid, invoice.id],
            )
          ).rows.length,
          0,
        );
        await assert.rejects(
          remove("missing", "invoice", revision),
          /Workspace changed/,
        );
      }
      assert.equal(current.workspace.documents.length, 0);
      assert.deepEqual(current.workspace.counters, counters);
      await assert.rejects(
        db.exec("delete from public.jp_invoices"),
        /permission denied/,
      );
      await db.exec("reset role");
      assert.equal(
        (
          await db.query(
            "select action from public.jp_audit_logs where workspace_id=$1",
            [wid],
          )
        ).rows.length,
        quotes.length + invoices.length,
      );
      assert.equal(
        (
          await db.query(
            "select id from public.jp_invoices where workspace_id=$1",
            [otherWid],
          )
        ).rows.length,
        1,
      );
    } finally {
      await db.close();
    }
  }
});
