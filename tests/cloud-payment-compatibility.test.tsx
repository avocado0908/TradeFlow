import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createWorkspace } from "../src/lib/demo-data";
import { undoInvoicePayment } from "../src/lib/model";
import { saveCloudWorkspace } from "./support/legacy-supabase-repository";

function correctionWorkspace() {
  const workspace = createWorkspace();
  const paid = workspace.documents[4];
  workspace.documents = [
    undoInvoicePayment(
      { ...paid, installation: undefined },
      paid.payments[0].id,
    ),
  ];
  workspace.demo = false;
  return workspace;
}

test("cloud corrections stop before writing when the database has not been upgraded", async () => {
  const workspace = correctionWorkspace();
  const calls: string[] = [];
  const client = {
    rpc: async (name: string) => {
      calls.push(name);
      return { data: { revision: 1, role: "staff", workspace }, error: null };
    },
  } as unknown as SupabaseClient;
  await assert.rejects(
    saveCloudWorkspace(client, workspace, 1, "request"),
    /run the full 202611130001_undo_invoice_payments.sql/,
  );
  assert.deepEqual(
    calls,
    ["jp_load_workspace"],
    "No save RPC should run against an old database.",
  );
});

test("upgraded cloud databases receive corrections and retain payment metadata", async () => {
  const workspace = correctionWorkspace();
  const calls: string[] = [];
  const client = {
    rpc: async (name: string) => {
      calls.push(name);
      return {
        data: {
          revision: name === "jp_save_workspace" ? 2 : 1,
          role: "staff",
          capabilities: { undoPayments: true, undoPaymentToZero: true },
          workspace,
        },
        error: null,
      };
    },
  } as unknown as SupabaseClient;
  const saved = await saveCloudWorkspace(client, workspace, 1, "request");
  assert.deepEqual(calls, ["jp_load_workspace", "jp_save_workspace"]);
  assert.equal(saved.revision, 2);
  assert.equal(saved.workspace.documents[0].payments[0].amountCents, 0);
});
