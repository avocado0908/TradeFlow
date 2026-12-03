import { z } from "zod";
import { calculate } from "@/pdf/calculate";
import { referenceBusiness } from "@/pdf/business-settings";
import { demoDocumentNote } from "./demo-data";
import { catalogSchema } from "./catalog";
import { installationDate, installationSchema } from "./installations";
import {
  customerFormSchema,
  pdfRequestSchema,
  savedTotalsSchema,
} from "./validation";
import type { BusinessDocument, Workspace } from "./model";
import type { BusinessSettings } from "@/pdf/types";

const positiveInt = z.number().int().positive();
const requiredId = z.string().min(1);
const customer = customerFormSchema.extend({ id: requiredId });
const payment = z.object({
  id: requiredId,
  date: installationDate,
  amountCents: z.number().int().nonnegative(),
  reference: z.string(),
  reversesPaymentId: requiredId.optional(),
  originalAmountCents: positiveInt.optional(),
  undoneAt: z.iso.datetime().optional(),
});
const document = pdfRequestSchema.extend({
  id: requiredId,
  status: z.enum(["draft", "sent", "accepted", "rejected", "cancelled"]),
  payments: z.array(payment),
  createdAt: z.iso.datetime(),
  sourceQuotationId: requiredId.optional(),
  customerId: requiredId.optional(),
  installation: installationSchema.nullish(),
});
const schema = z.object({
  version: z.literal(1),
  demo: z.boolean(),
  documents: z.array(document),
  customers: z.array(customer),
  catalog: catalogSchema,
  business: pdfRequestSchema.shape.business,
  counters: z.object({ invoice: positiveInt, quotation: positiveInt }),
  draftEpoch: requiredId.optional(),
});

function rebrandDemoDefaults(business: BusinessSettings) {
  if (business.companyName === "JP Glass Portfolio Demo")
    business.companyName = referenceBusiness.companyName;
  if (business.footerName === "JP Glass Manager Demo")
    business.footerName = referenceBusiness.footerName;
  if (business.email === "office@jpglass.example.test")
    business.email = referenceBusiness.email;
}

export function parseDemoWorkspace(raw: string): Workspace {
  const workspace = schema.parse(JSON.parse(raw));
  rebrandDemoDefaults(workspace.business);
  const ids = new Set<string>();
  const numbers = new Set<string>();
  const quotationIds = new Set(
    workspace.documents
      .filter((doc) => doc.kind === "quotation")
      .map((doc) => doc.id),
  );
  const converted = new Set<string>();
  for (const doc of workspace.documents) {
    calculate(doc.data);
    rebrandDemoDefaults(doc.business);
    if (
      doc.data.notes ===
      "Fictional sample document for exploring JP Glass Manager."
    )
      doc.data.notes = demoDocumentNote;
    if (ids.has(doc.id) || numbers.has(doc.data.number))
      throw new Error("Duplicate document in saved workspace.");
    ids.add(doc.id);
    numbers.add(doc.data.number);
    if (doc.sourceQuotationId) {
      if (
        !quotationIds.has(doc.sourceQuotationId) ||
        converted.has(doc.sourceQuotationId)
      )
        throw new Error("Invalid quotation conversion in saved workspace.");
      converted.add(doc.sourceQuotationId);
    }
  }
  for (const kind of ["invoice", "quotation"] as const) {
    while (numbers.has(formatDocumentNumber(kind, workspace.counters[kind])))
      workspace.counters[kind]++;
  }
  return workspace;
}

export function formatDocumentNumber(
  kind: BusinessDocument["kind"],
  sequence: number,
) {
  return `${kind === "invoice" ? "INV" : "QUO"}-${String(sequence).padStart(4, "0")}`;
}

export function saveDraft(
  workspace: Workspace,
  draft: BusinessDocument,
): Workspace {
  const existing = workspace.documents.find((doc) => doc.id === draft.id);
  if (existing && existing.status !== "draft")
    throw new Error(
      "Only drafts can be edited. Duplicate this document to create a correction.",
    );
  if (draft.sourceQuotationId && !existing) {
    if (
      !workspace.documents.some(
        (doc) =>
          doc.id === draft.sourceQuotationId &&
          doc.kind === "quotation" &&
          doc.status === "accepted",
      )
    )
      throw new Error("Accept the quotation before converting it.");
    if (
      workspace.documents.some(
        (doc) => doc.sourceQuotationId === draft.sourceQuotationId,
      )
    )
      throw new Error("An invoice already exists for this quotation.");
  }
  const numbers = new Set(workspace.documents.map((doc) => doc.data.number));
  let sequence = workspace.counters[draft.kind];
  while (numbers.has(formatDocumentNumber(draft.kind, sequence))) sequence++;
  const data = {
    ...draft.data,
    number: existing?.data.number ?? formatDocumentNumber(draft.kind, sequence),
    savedTotals: undefined,
  };
  return {
    ...workspace,
    documents: [
      {
        ...draft,
        sourceQuotationId: existing
          ? existing.sourceQuotationId
          : draft.sourceQuotationId,
        data: {
          ...data,
          savedTotals: savedTotalsSchema.parse(calculate(data)),
        },
      },
      ...workspace.documents.filter((doc) => doc.id !== draft.id),
    ],
    counters: existing
      ? workspace.counters
      : { ...workspace.counters, [draft.kind]: sequence + 1 },
  };
}
