import type { BusinessSettings, InvoiceData, QuotationData } from "@/pdf/types";
import { calculate } from "@/pdf/calculate";
import type { CatalogEntry } from "./catalog";
import type { Installation } from "./installations";
export type Kind = "invoice" | "quotation";
export type Status = "draft" | "sent" | "accepted" | "rejected" | "cancelled";
export interface Customer {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  billingAddress: string;
  siteAddress: string;
  notes: string;
}
export interface Payment {
  id: string;
  date: string;
  amountCents: number;
  reference: string;
  reversesPaymentId?: string;
  originalAmountCents?: number;
  undoneAt?: string;
}
export interface BusinessDocument {
  id: string;
  kind: Kind;
  status: Status;
  data: InvoiceData & QuotationData;
  business: BusinessSettings;
  payments: Payment[];
  createdAt: string;
  sourceQuotationId?: string;
  customerId?: string;
  /** Scheduling metadata; independent of the issued financial snapshot. */
  installation?: Installation | null;
}
export interface Workspace {
  version: 1;
  demo: boolean;
  draftEpoch?: string;
  documents: BusinessDocument[];
  customers: Customer[];
  catalog: CatalogEntry[];
  business: BusinessSettings;
  counters: Record<Kind, number>;
}
export function removeDocument(
  workspace: Workspace,
  id: string,
  kind: Kind,
): Workspace {
  if (
    !workspace.documents.some(
      (document) => document.id === id && document.kind === kind,
    )
  )
    throw new Error("Document not found.");
  return {
    ...workspace,
    documents: workspace.documents
      .filter((document) => document.id !== id)
      .map((document) => {
        if (
          kind === "quotation" &&
          document.kind === "invoice" &&
          document.sourceQuotationId === id
        ) {
          const { sourceQuotationId, ...retained } = document;
          return retained;
        }
        return document;
      }),
  };
}
export function removeDraftDocument(
  workspace: Workspace,
  id: string,
  kind: Kind,
): Workspace {
  const document = workspace.documents.find((document) => document.id === id);
  if (
    !document ||
    document.kind !== kind ||
    document.status !== "draft" ||
    document.payments.length
  )
    throw new Error(
      `Only draft ${kind}s without payment history can be deleted.`,
    );
  if (
    kind === "quotation" &&
    workspace.documents.some((document) => document.sourceQuotationId === id)
  )
    throw new Error("A quotation linked to an invoice cannot be deleted.");
  return {
    ...workspace,
    documents: workspace.documents.filter((document) => document.id !== id),
  };
}
export function removeDraftQuotation(
  workspace: Workspace,
  id: string,
): Workspace {
  return removeDraftDocument(workspace, id, "quotation");
}
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Pacific/Auckland",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function offsetDate(days: number) {
  const d = new Date(today() + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function formatDate(value: string, withYear = false) {
  return new Intl.DateTimeFormat("en-NZ", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}
export function titleFor(kind: Kind) {
  return kind === "invoice" ? "Invoice" : "Quotation";
}
export function routeFor(kind: Kind) {
  return kind === "invoice" ? "/invoices" : "/quotations";
}
export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
}
export function documentMatchesCustomer(
  doc: BusinessDocument,
  customer: Customer,
) {
  if (doc.customerId) return doc.customerId === customer.id;
  if (customer.name || customer.company)
    return (
      doc.data.customer.name === customer.name &&
      (doc.data.customer.company || "") === customer.company
    );
  return Boolean(
    (customer.email && doc.data.customer.email === customer.email) ||
    (customer.phone && doc.data.customer.phone === customer.phone) ||
    (customer.siteAddress && doc.data.siteAddress === customer.siteAddress),
  );
}
export function activePayments(doc: BusinessDocument) {
  const reversed = new Set(
    doc.payments.map((payment) => payment.reversesPaymentId).filter(Boolean),
  );
  return doc.payments.filter(
    (payment) =>
      payment.amountCents > 0 &&
      !payment.reversesPaymentId &&
      !reversed.has(payment.id),
  );
}
export function paidCents(doc: BusinessDocument) {
  return activePayments(doc).reduce(
    (sum, payment) => sum + payment.amountCents,
    0,
  );
}
export function undoInvoicePayment(
  doc: BusinessDocument,
  paymentId: string,
): BusinessDocument {
  if (doc.kind !== "invoice" || doc.status !== "sent")
    throw new Error("Only issued invoice payments can be undone.");
  const payment = activePayments(doc).find(
    (payment) => payment.id === paymentId,
  );
  if (!payment)
    throw new Error(
      "This payment has already been undone or no longer exists.",
    );
  return {
    ...doc,
    data: {
      ...doc.data,
      amountPaidCents: paidCents(doc) - payment.amountCents,
    },
    payments: doc.payments.map((entry) =>
      entry.id === payment.id
        ? {
            ...entry,
            amountCents: 0,
            originalAmountCents: payment.amountCents,
            undoneAt: new Date().toISOString(),
          }
        : entry,
    ),
  };
}
export function documentStatus(doc: BusinessDocument): string {
  if (doc.status === "cancelled") return "cancelled";
  if (doc.kind === "quotation") {
    if (
      doc.status === "sent" &&
      doc.data.validUntil &&
      doc.data.validUntil < today()
    )
      return "expired";
    return doc.status;
  }
  const total = calculate(doc.data).totalCents;
  const paid = paidCents(doc);
  if (paid >= total && total > 0) return "paid";
  if (doc.status === "draft") return "draft";
  if (doc.data.dueDate && doc.data.dueDate < today()) return "overdue";
  return paid > 0 ? "partially paid" : doc.status;
}
export function documentTotal(doc: BusinessDocument) {
  return calculate(doc.data).totalCents;
}
export function documentBalance(doc: BusinessDocument) {
  return Math.max(0, documentTotal(doc) - paidCents(doc));
}
