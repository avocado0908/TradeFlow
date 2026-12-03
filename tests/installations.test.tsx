import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createWorkspace } from "../src/lib/demo-data";
import {
  undoInvoicePayment,
  type BusinessDocument,
  type Workspace,
} from "../src/lib/model";
import {
  installationFromFields,
  installationPaymentStatus,
  installationSchema,
  scheduledInstallations,
} from "../src/lib/installations";
import {
  parseCloudSnapshot,
  saveCloudWorkspace,
} from "./support/legacy-supabase-repository";

function invoice(id = "job"): BusinessDocument {
  return {
    id,
    kind: "invoice",
    status: "draft",
    business: createWorkspace(true).business,
    payments: [],
    createdAt: "2026-11-14T00:00:00Z",
    installation: { date: "2026-11-20", time: "09:30" },
    data: {
      number: "INV-1001",
      date: "2026-11-14",
      customer: { name: "Test Customer" },
      siteAddress: "10 Example Street",
      pricingMode: "inclusive",
      items: [{ description: "Glass", quantity: "1", unitPriceCents: 11500 }],
    },
  };
}

test("installation dates and times validate real dates without changing invoice money", () => {
  assert.deepEqual(installationFromFields({ installationDate: "2026-11-20" }), {
    date: "2026-11-20",
    time: "",
  });
  assert.equal(
    installationFromFields({ installationDate: "", installationTime: "" }),
    null,
  );
  assert.throws(() => installationFromFields({ installationTime: "09:30" }));
  for (const value of [
    { date: "2026-02-30", time: "09:00" },
    { date: "2026-11-20", time: "24:00" },
    { date: "2026-11-20", time: "09:60" },
  ])
    assert.equal(installationSchema.safeParse(value).success, false);
  const doc = { ...invoice(), status: "sent" as const };
  assert.equal(installationPaymentStatus(doc), "Unpaid");
  doc.payments = [
    {
      id: "payment",
      date: "2026-11-14",
      amountCents: 5000,
      reference: "Deposit",
    },
  ];
  assert.equal(installationPaymentStatus(doc), "Partially paid");
  doc.payments[0].amountCents = 11500;
  assert.equal(installationPaymentStatus(doc), "Paid");
  assert.equal(
    installationPaymentStatus(undoInvoicePayment(doc, "payment")),
    "Unpaid",
  );
});

test("calendar sorts by local installation date/time and excludes unscheduled or cancelled projects", () => {
  const early = invoice("early"),
    late = {
      ...invoice("late"),
      installation: { date: "2026-11-20", time: "15:00" },
    },
    untimed = {
      ...invoice("untimed"),
      installation: { date: "2026-11-20", time: "" },
    };
  assert.deepEqual(
    scheduledInstallations([
      untimed,
      late,
      { ...invoice("cancelled"), status: "cancelled" },
      { ...invoice("quote"), kind: "quotation" },
      { ...invoice("unscheduled"), installation: null },
      early,
    ]).map((doc) => doc.id),
    ["early", "late", "untimed"],
  );
});

test("an older cloud database stops scheduling before any write", async () => {
  const workspace = createWorkspace(true);
  workspace.documents = [invoice()];
  const calls: string[] = [];
  const client = {
    rpc: async (name: string) => {
      calls.push(name);
      return {
        data: { revision: 0, role: "admin", workspace: createWorkspace(true) },
        error: null,
      };
    },
  } as unknown as SupabaseClient;
  await assert.rejects(
    saveCloudWorkspace(client, workspace, 0, randomUUID()),
    /202611140002_installation_calendar.sql/,
  );
  assert.deepEqual(calls, ["jp_load_workspace"]);
});

test("installation metadata round-trips through PostgreSQL and can be rescheduled after issue", async () => {
  for (const upgraded of [false, true]) {
    const db = new PGlite();
    try {
      await db.exec(
        `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
      );
      const migrations = [
        "202611110001_shared_workspace.sql",
        ...(upgraded
          ? [
              "202611130001_undo_invoice_payments.sql",
              "202611130004_optional_customer_names.sql",
              "202611140001_accept_cancelled_quotations.sql",
            ]
          : []),
        "202611140002_installation_calendar.sql",
        "202611140002_installation_calendar.sql",
      ];
      for (const file of migrations)
        await db.exec(
          await readFile(
            new URL(`../supabase/migrations/${file}`, import.meta.url),
            "utf8",
          ),
        );
      const actor = randomUUID();
      await db.exec(
        `insert into auth.users values('${actor}');insert into public.jp_staff values('${actor}','00000000-0000-0000-0000-000000000001','staff',true);`,
      );
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        actor,
      ]);
      await db.exec("set role authenticated");
      const load = async () =>
        parseCloudSnapshot(
          (
            await db.query<{ result: unknown }>(
              "select public.jp_load_workspace() result",
            )
          ).rows[0].result,
        );
      const save = async (state: Workspace, revision: number) =>
        parseCloudSnapshot(
          (
            await db.query<{ result: unknown }>(
              "select public.jp_save_workspace($1::jsonb,$2::bigint,$3::uuid,false) result",
              [JSON.stringify(state), revision, randomUUID()],
            )
          ).rows[0].result,
        );
      let current = await load();
      assert.equal(current.installationScheduling, true);
      const initial = structuredClone(current.workspace);
      initial.documents = [invoice()];
      current = await save(initial, current.revision);
      assert.deepEqual(current.workspace.documents[0].installation, {
        date: "2026-11-20",
        time: "09:30",
      });
      let next = structuredClone(current.workspace);
      next.documents[0].status = "sent";
      current = await save(next, current.revision);
      const snapshot = structuredClone(current.workspace.documents[0].data);
      next = structuredClone(current.workspace);
      next.documents[0].installation = { date: "2026-11-21", time: "14:00" };
      next.documents[0].payments = [
        {
          id: "deposit",
          date: "2026-11-14",
          amountCents: 5000,
          reference: "Deposit",
        },
      ];
      current = await save(next, current.revision);
      assert.deepEqual(current.workspace.documents[0].installation, {
        date: "2026-11-21",
        time: "14:00",
      });
      assert.equal(
        installationPaymentStatus(current.workspace.documents[0]),
        "Partially paid",
      );
      assert.deepEqual(
        {
          ...current.workspace.documents[0].data,
          amountPaidCents: snapshot.amountPaidCents,
        },
        snapshot,
      );
      // Old clients omit scheduling metadata, so their unrelated saves must preserve it.
      next = structuredClone(current.workspace);
      delete next.documents[0].installation;
      current = await save(next, current.revision);
      assert.equal(
        current.workspace.documents[0].installation?.date,
        "2026-11-21",
      );
      next = structuredClone(current.workspace);
      next.documents[0].installation = { date: "2026-11-21", time: "25:00" };
      await assert.rejects(
        save(next, current.revision),
        /Invalid installation date or time/,
      );
      next = structuredClone(current.workspace);
      next.documents[0].installation = { date: "2026-02-30", time: "10:00" };
      await assert.rejects(
        save(next, current.revision),
        /date\/time field value out of range/,
      );
      next = structuredClone(current.workspace);
      next.documents[0].data.items[0].unitPriceCents = 20000;
      await assert.rejects(
        save(next, current.revision),
        /Issued document details cannot be changed/,
      );
      next = structuredClone(current.workspace);
      next.documents[0].installation = null;
      current = await save(next, current.revision);
      assert.equal(current.workspace.documents[0].installation, null);
      assert.equal(
        current.workspace.documents[0].payments[0].amountCents,
        5000,
      );
      assert.equal(
        scheduledInstallations(current.workspace.documents).length,
        0,
      );
      await assert.rejects(
        save(current.workspace, current.revision - 1),
        /Workspace changed/,
      );
      await assert.rejects(
        db.query(
          "update public.jp_invoices set installation_date='2026-11-22'",
        ),
        /permission denied/,
      );
    } finally {
      await db.close();
    }
  }
});
