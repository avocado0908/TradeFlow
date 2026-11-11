import type { BusinessSettings, InvoiceData, QuotationData } from "@/pdf/types";
import { calculate } from "@/pdf/calculate";
import type { CatalogEntry } from "./catalog";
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
}
export interface Workspace {
  version: 1;
  demo: boolean;
  documents: BusinessDocument[];
  customers: Customer[];
  catalog: CatalogEntry[];
  business: BusinessSettings;
  counters: Record<Kind, number>;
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
export function paidCents(doc: BusinessDocument) {
  return doc.payments.reduce((s, p) => s + p.amountCents, 0);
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
