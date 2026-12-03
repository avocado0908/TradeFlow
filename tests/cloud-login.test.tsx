import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createWorkspace } from "../src/lib/demo-data";
import {
  loadCloudWorkspace,
  parseCloudSnapshot,
} from "./support/legacy-supabase-repository";
import { paidCents } from "../src/lib/model";

function snapshotWithZeroPayments() {
  const workspace = createWorkspace();
  return {
    revision: 1,
    role: "staff",
    workspace: {
      ...workspace,
      demo: false,
      documents: workspace.documents.map((document, index) =>
        index === 4
          ? {
              ...document,
              data: { ...document.data, amountPaidCents: 0 },
              payments: [
                {
                  id: "zero-payment-one",
                  date: "2026-11-11",
                  amountCents: 0,
                  reference: "Corrected receipt",
                  originalAmountCents: 100000,
                  undoneAt: "2026-11-13T01:00:00Z",
                },
                {
                  id: "zero-payment-two",
                  date: "2026-11-12",
                  amountCents: 0,
                  reference: "Corrected final receipt",
                  originalAmountCents: 70200,
                  undoneAt: "2026-11-13T01:00:01+00:00",
                },
              ],
            }
          : document,
      ),
    },
  };
}

test("sign-in loads an invoice with zero-value payments and preserves correction history", async () => {
  const snapshot = snapshotWithZeroPayments();
  const client = {
    rpc: async () => ({ data: snapshot, error: null }),
  } as unknown as SupabaseClient;
  const loaded = await loadCloudWorkspace(client);
  const invoice = loaded.workspace.documents[4];
  assert.deepEqual(invoice.payments, snapshot.workspace.documents[4].payments);
  assert.equal(invoice.payments.length, 2);
  assert.equal(paidCents(invoice), 0);
  assert.equal(invoice.data.amountPaidCents, 0);
});

test("sign-in validation still rejects negative payment amounts", () => {
  const snapshot = snapshotWithZeroPayments();
  snapshot.workspace.documents[4].payments[0].amountCents = -1;
  assert.throws(() => parseCloudSnapshot(snapshot));
});
