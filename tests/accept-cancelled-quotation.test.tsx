import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { createWorkspace } from "../src/lib/demo-data";
import type { Workspace, BusinessDocument } from "../src/lib/model";

test("cancelled quotations can be accepted with their snapshots and invoice links preserved", async () => {
  for (const upgraded of [false, true]) {
    const db = new PGlite();
    type Snapshot = { workspace: Workspace; revision: number };
    try {
      await db.exec(
        `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
      );
      const migrate = async (file: string) =>
        db.exec(
          await readFile(
            new URL(`../supabase/migrations/${file}`, import.meta.url),
            "utf8",
          ),
        );
      await migrate("202611110001_shared_workspace.sql");
      if (upgraded) {
        await migrate("202611130001_undo_invoice_payments.sql");
        await migrate("202611130004_optional_customer_names.sql");
      }
      const actor = randomUUID();
      await db.exec(
        `insert into auth.users values('${actor}'); insert into public.jp_staff values('${actor}','00000000-0000-0000-0000-000000000001','admin',true);`,
      );
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        actor,
      ]);
      await db.exec("set role authenticated");
      const save = async (state: Workspace, revision: number) =>
        (
          await db.query<{ result: Snapshot }>(
            "select public.jp_save_workspace($1::jsonb,$2::bigint,$3::uuid,false) result",
            [JSON.stringify(state), revision, randomUUID()],
          )
        ).rows[0].result;
      const workspace = createWorkspace(true);
      workspace.documents = [
        {
          id: "quote",
          kind: "quotation",
          status: "draft",
          payments: [],
          business: workspace.business,
          createdAt: "2026-11-14T00:00:00Z",
          data: {
            number: "",
            date: "2026-11-14",
            customer: { name: "Test Customer" },
            siteAddress: "10 Example Street",
            pricingMode: "inclusive",
            items: [
              { description: "Glass", quantity: "1", unitPriceCents: 11500 },
            ],
          },
        },
      ];
      let current = await save(workspace, 0);
      const transition = (id: string, status: BusinessDocument["status"]) =>
        save(
          {
            ...current.workspace,
            documents: current.workspace.documents.map((doc) =>
              doc.id === id ? { ...doc, status } : doc,
            ),
          },
          current.revision,
        );
      current = await transition("quote", "sent");
      current = await transition("quote", "cancelled");
      const cancelled = structuredClone(current.workspace.documents[0]);
      const counters = structuredClone(current.workspace.counters);
      await assert.rejects(
        transition("quote", "accepted"),
        /Invalid document status transition/,
      );
      await db.exec("reset role");
      await migrate("202611140001_accept_cancelled_quotations.sql");
      await migrate("202611140001_accept_cancelled_quotations.sql");
      await db.exec("set role authenticated");
      for (const status of ["sent", "draft", "rejected"] as const)
        await assert.rejects(
          transition("quote", status),
          /Invalid document status transition/,
        );
      const edited = structuredClone(current.workspace);
      edited.documents[0].status = "accepted";
      edited.documents[0].data.items[0].unitPriceCents = 23000;
      await assert.rejects(
        save(edited, current.revision),
        /Issued document details cannot be changed/,
      );
      const revision = current.revision;
      current = await transition("quote", "accepted");
      assert.equal(current.revision, revision + 1);
      assert.deepEqual(current.workspace.documents[0], {
        ...cancelled,
        status: "accepted",
      });
      assert.deepEqual(current.workspace.counters, counters);
      const invoice: BusinessDocument = {
        ...cancelled,
        id: "invoice",
        kind: "invoice",
        status: "draft",
        sourceQuotationId: cancelled.id,
        data: { ...cancelled.data, number: "" },
      };
      current = await save(
        {
          ...current.workspace,
          documents: [...current.workspace.documents, invoice],
        },
        current.revision,
      );
      const linkedInvoice = structuredClone(
        current.workspace.documents.find((doc) => doc.id === "invoice"),
      );
      current = await transition("quote", "cancelled");
      current = await transition("quote", "accepted");
      assert.deepEqual(
        current.workspace.documents.find((doc) => doc.id === "invoice"),
        linkedInvoice,
      );
      assert.equal(
        current.workspace.documents.filter(
          (doc) => doc.sourceQuotationId === "quote",
        ).length,
        1,
      );
      current = await transition("invoice", "sent");
      current = await transition("invoice", "cancelled");
      for (const status of ["sent", "draft", "accepted"] as const)
        await assert.rejects(
          transition("invoice", status),
          /Invalid document status transition/,
        );
    } finally {
      await db.close();
    }
  }
});
