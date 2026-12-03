import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { pdfRequestSchema } from "@/lib/validation";
import { catalogSchema } from "@/lib/catalog";
import { calculate } from "@/pdf/calculate";
import type { Workspace, Kind } from "@/lib/model";
import { installationSchema } from "@/lib/installations";
const customer = z.object({
  id: z.string().min(1),
  name: z.string().trim().max(100),
  company: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  billingAddress: z.string().default(""),
  siteAddress: z.string().default(""),
  notes: z.string().default(""),
});
const document = z.object({
  id: z.string().min(1),
  kind: z.enum(["invoice", "quotation"]),
  status: z.enum(["draft", "sent", "accepted", "rejected", "cancelled"]),
  data: pdfRequestSchema.shape.data,
  business: pdfRequestSchema.shape.business,
  payments: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      amountCents: z.number().int().nonnegative(),
      originalAmountCents: z.number().int().positive().optional(),
      undoneAt: z.iso.datetime({ offset: true }).optional(),
      reference: z.string(),
      reversesPaymentId: z.string().min(1).max(100).optional(),
    }),
  ),
  createdAt: z.string(),
  sourceQuotationId: z.string().optional(),
  installation: installationSchema.nullish(),
});
const schema = z.object({
  installationScheduling: z.boolean().optional(),
  capabilities: z
    .object({
      undoPayments: z.boolean(),
      undoPaymentToZero: z.boolean().optional(),
    })
    .optional(),
  revision: z.number().int().nonnegative(),
  role: z.enum(["admin", "staff"]),
  workspace: z.object({
    version: z.literal(1),
    demo: z.literal(false),
    documents: z.array(document),
    customers: z.array(customer),
    catalog: catalogSchema,
    business: pdfRequestSchema.shape.business,
    counters: z.object({
      invoice: z.number().int().positive(),
      quotation: z.number().int().positive(),
    }),
  }),
});
export interface CloudSnapshot {
  installationScheduling?: boolean;
  capabilities?: { undoPayments: boolean; undoPaymentToZero?: boolean };
  revision: number;
  role: "admin" | "staff";
  workspace: Workspace;
}
export function parseCloudSnapshot(value: unknown): CloudSnapshot {
  const parsed = schema.parse(value);
  parsed.workspace.documents.forEach((doc) => calculate(doc.data));
  return parsed;
}
export class CloudConflictError extends Error {}
export async function loadCloudWorkspace(
  client: SupabaseClient,
): Promise<CloudSnapshot> {
  const { data, error } = await client.rpc("jp_load_workspace");
  if (error) throw new Error(error.message);
  return parseCloudSnapshot(data);
}
export async function saveCloudWorkspace(
  client: SupabaseClient,
  workspace: Workspace,
  revision: number,
  requestId: string,
  importing = false,
): Promise<CloudSnapshot> {
  // Validate before making a write. The SQL function independently checks money,
  // snapshots, permissions, revision, numbering, transitions and payment history.
  parseCloudSnapshot({
    workspace: { ...workspace, demo: false },
    revision,
    role: "admin",
  });
  const needsZeroPaymentSupport = workspace.documents.some((doc) =>
    doc.payments.some(
      (payment) =>
        payment.originalAmountCents !== undefined || payment.undoneAt,
    ),
  );
  const needsReversalSupport = workspace.documents.some((doc) =>
    doc.payments.some((payment) => payment.reversesPaymentId),
  );
  const needsInstallationSupport = workspace.documents.some(
    (doc) => doc.installation,
  );
  if (
    needsZeroPaymentSupport ||
    needsReversalSupport ||
    needsInstallationSupport
  ) {
    const snapshot = await loadCloudWorkspace(client);
    if (needsInstallationSupport && !snapshot.installationScheduling)
      throw new Error(
        "Installation scheduling needs a database update. Run 202611140002_installation_calendar.sql in Supabase SQL Editor, then refresh. No changes were saved.",
      );
    if (
      (needsZeroPaymentSupport && !snapshot.capabilities?.undoPaymentToZero) ||
      (needsReversalSupport && !snapshot.capabilities?.undoPayments)
    )
      throw new Error(
        "To set a recorded payment to $0.00, update the database first: run the full 202611130001_undo_invoice_payments.sql file in Supabase SQL Editor, then refresh. No payment changes were saved.",
      );
  }
  const args = {
    p_state: { ...workspace, demo: false },
    p_expected_revision: revision,
    p_request_id: requestId,
    p_import: importing,
  };
  let result = await client.rpc("jp_save_workspace", args);
  // Re-use the same idempotency ID if a transport error made the result unknown.
  if (result.error && !result.error.code)
    result = await client.rpc("jp_save_workspace", args);
  if (result.error) {
    if (result.error.code === "40001")
      throw new CloudConflictError(result.error.message);
    throw new Error(result.error.message);
  }
  return parseCloudSnapshot(result.data);
}

export async function deleteCloudDraftDocument(
  client: SupabaseClient,
  documentId: string,
  kind: Kind,
  revision: number,
  requestId: string,
): Promise<CloudSnapshot> {
  const args = {
    p_document_id: documentId,
    p_expected_revision: revision,
    p_request_id: requestId,
  };
  const rpc =
    kind === "invoice"
      ? "jp_delete_draft_invoice"
      : "jp_delete_draft_quotation";
  let result = await client.rpc(rpc, args);
  if (result.error && !result.error.code) result = await client.rpc(rpc, args);
  if (result.error) {
    if (result.error.code === "40001")
      throw new CloudConflictError(result.error.message);
    if (["PGRST202", "42883"].includes(result.error.code))
      throw new Error(
        `Draft ${kind} deletion needs a database update. Run ${kind === "invoice" ? "202611130003_delete_draft_invoices.sql" : "202611130002_delete_draft_quotations.sql"} in Supabase SQL Editor, then refresh and try again. No ${kind} was deleted.`,
      );
    throw new Error(result.error.message);
  }
  return parseCloudSnapshot(result.data);
}

export async function deleteCloudDocument(
  client: SupabaseClient,
  documentId: string,
  kind: Kind,
  revision: number,
  requestId: string,
): Promise<CloudSnapshot> {
  const args = {
    p_document_id: documentId,
    p_kind: kind,
    p_expected_revision: revision,
    p_request_id: requestId,
  };
  let result = await client.rpc("jp_delete_document", args);
  if (result.error && !result.error.code)
    result = await client.rpc("jp_delete_document", args);
  if (result.error) {
    if (result.error.code === "40001")
      throw new CloudConflictError(result.error.message);
    if (["PGRST202", "42883"].includes(result.error.code))
      throw new Error(
        "Document deletion needs a database update. Run 202611160001_delete_any_documents.sql in Supabase SQL Editor, then refresh. No document was deleted.",
      );
    throw new Error(result.error.message);
  }
  return parseCloudSnapshot(result.data);
}
