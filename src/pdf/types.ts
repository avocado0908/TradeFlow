import type { OptionSelection } from "../lib/item-options";
export type Discount = { type: "percentage" | "fixed"; value: number };
export interface LineItem {
  lineId?: string;
  parentLineId?: string;
  addonGroupId?: string;
  addonChoiceId?: string;
  catalogId?: string;
  optionSelections?: OptionSelection[];
  description: string;
  colour?: string;
  quantity: string;
  unit?: string;
  /** Integer cents, interpreted according to pricingMode. */
  unitPriceCents: number;
  discount?: Discount;
}
export interface BusinessSettings {
  companyName: string;
  footerName: string;
  contactName?: string;
  phone?: string;
  email?: string;
  address?: string;
  gstNumber?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  footerMessage?: string;
  quotationTerms?: string;
  invoiceTerms?: string;
}
export interface DocumentData {
  number: string;
  date: string; // ISO YYYY-MM-DD
  customer: {
    name: string;
    company?: string;
    billingAddress?: string;
    email?: string;
    phone?: string;
  };
  siteAddress?: string;
  projectTitle?: string;
  items: LineItem[];
  discount?: Discount;
  pricingMode: "exclusive" | "inclusive" | "exempt";
  gstRate?: number;
  notes?: string;
  terms?: string;
  /** Optional authoritative saved snapshot; mismatches stop export. */
  savedTotals?: {
    subtotalCents: number;
    documentDiscountCents: number;
    netCents: number;
    gstCents: number;
    totalCents: number;
  };
}
export interface InvoiceData extends DocumentData {
  dueDate?: string;
  amountPaidCents?: number;
  paymentReference?: string;
  paymentInstructions?: string;
}
export interface QuotationData extends DocumentData {
  validUntil?: string;
}
export interface TemplateProps<T extends DocumentData> {
  data: T;
  business: BusinessSettings;
  logo: string;
}
