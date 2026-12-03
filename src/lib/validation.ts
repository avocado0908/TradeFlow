import { z } from "zod";
import { Decimal } from "decimal.js";
import type { Discount, DocumentData } from "@/pdf/types";
import { optionSelectionsSchema } from "./item-options";
import { installationFields } from "./installations";
const decimal = (label: string, positive = false) =>
  z
    .string()
    .trim()
    .refine(
      (v) =>
        /^\d+(\.\d{1,6})?$/.test(v) &&
        Number.isFinite(Number(v)) &&
        (positive ? Number(v) > 0 : Number(v) >= 0),
      `Enter a valid ${label}.`,
    );
const dollars = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    "Use a positive amount with up to 2 decimal places.",
  )
  .refine((v) => Number(v) <= 100000000, "Amount is too large.");
export const itemFormSchema = z
  .object({
    lineId: z.string().min(1).max(200).optional(),
    parentLineId: z.string().min(1).max(200).optional(),
    addonGroupId: z.string().min(1).max(100).optional(),
    addonChoiceId: z.string().min(1).max(100).optional(),
    catalogId: z.string().optional(),
    optionSelections: optionSelectionsSchema.optional(),
    description: z
      .string()
      .trim()
      .min(1, "Describe the service.")
      .max(1200, "Keep descriptions under 1,200 characters."),
    colour: z
      .string()
      .trim()
      .max(80, "Keep colours under 80 characters.")
      .optional(),
    quantity: decimal("quantity", true),
    unit: z.string().max(12),
    unitPrice: dollars,
    discountType: z.enum(["none", "percentage", "fixed"]),
    discountValue: decimal("discount"),
  })
  .superRefine((v, ctx) => {
    if (
      ![v.quantity, v.unitPrice, v.discountValue].every((x) =>
        /^\d+(\.\d{1,6})?$/.test(x),
      )
    )
      return;
    const gross = new Decimal(v.quantity || 0).mul(v.unitPrice || 0);
    if (v.discountType === "percentage" && Number(v.discountValue) > 100)
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Discount cannot exceed 100%.",
      });
    if (
      v.discountType === "fixed" &&
      new Decimal(v.discountValue || 0).gt(gross)
    )
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Discount cannot exceed the line amount.",
      });
    if (
      v.discountType === "fixed" &&
      !/^\d+(\.\d{1,2})?$/.test(v.discountValue)
    )
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Use at most 2 decimal places for a dollar discount.",
      });
  });
export type ItemValues = z.infer<typeof itemFormSchema>;
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
  .refine((v) => {
    const d = new Date(v + "T12:00:00Z");
    return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === v;
  }, "Choose a valid date.");
export const customerFormSchema = z.object({
  name: z.string().trim().max(100),
  company: z.string().max(100),
  email: z.union([z.email("Enter a valid email address."), z.literal("")]),
  phone: z.string().max(40),
  billingAddress: z.string().max(300),
  siteAddress: z.string().max(300),
  notes: z.string().max(2000),
});
export type CustomerValues = z.infer<typeof customerFormSchema>;
export const editorSchema = z
  .object({
    customerName: z.string().trim().max(100),
    customerId: z.string().min(1).optional(),
    ...installationFields,
    company: z.string().max(100),
    email: z.union([z.email("Enter a valid email."), z.literal("")]),
    phone: z.string().max(40),
    billingAddress: z.string().max(300),
    siteAddress: z
      .string()
      .trim()
      .min(1, "Enter the installation / site address.")
      .max(300, "Keep the site address under 300 characters."),
    date,
    dueDate: z.union([date, z.literal("")]),
    projectTitle: z.string().max(160),
    items: z.array(itemFormSchema).min(1, "Add at least one service or item."),
    pricingMode: z.enum(["exclusive", "inclusive", "exempt"]),
    gstRate: decimal("GST rate"),
    discountType: z.enum(["none", "percentage", "fixed"]),
    discountValue: decimal("discount"),
    notes: z.string().max(10000),
    terms: z.string().max(20000),
    paymentReference: z.string().max(100),
    paymentInstructions: z.string().max(4000),
  })
  .superRefine((v, ctx) => {
    if (v.installationTime && !v.installationDate)
      ctx.addIssue({
        code: "custom",
        path: ["installationDate"],
        message: "Choose an installation date before adding a time.",
      });
    if (Number(v.gstRate) > 100)
      ctx.addIssue({
        code: "custom",
        path: ["gstRate"],
        message: "GST must be between 0 and 100%.",
      });
    if (v.discountType === "percentage" && Number(v.discountValue) > 100)
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Discount cannot exceed 100%.",
      });
    if (v.dueDate && v.dueDate < v.date)
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Choose a date on or after the issue date.",
      });
    if (
      v.discountType === "fixed" &&
      !/^\d+(\.\d{1,2})?$/.test(v.discountValue)
    )
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Use at most 2 decimal places for a dollar discount.",
      });
  });
export type EditorValues = z.infer<typeof editorSchema>;
export function toCents(value: string) {
  return new Decimal(value)
    .mul(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
}
function toDiscount(type: string, value: string): Discount | undefined {
  return type === "none" || !Number(value)
    ? undefined
    : {
        type: type as "percentage" | "fixed",
        value: type === "fixed" ? toCents(value) : Number(value),
      };
}
export function itemFromForm(item: ItemValues) {
  return {
    lineId: item.lineId,
    parentLineId: item.parentLineId,
    addonGroupId: item.addonGroupId,
    addonChoiceId: item.addonChoiceId,
    description: item.description,
    catalogId: item.catalogId,
    optionSelections: item.optionSelections?.map((option) => ({ ...option })),
    colour: item.colour?.trim() || undefined,
    quantity: item.quantity,
    unit: item.unit,
    unitPriceCents: toCents(item.unitPrice),
    discount: toDiscount(item.discountType, item.discountValue),
  };
}
export function dataFromForm(
  values: EditorValues,
  number: string,
): DocumentData & {
  dueDate?: string;
  validUntil?: string;
  paymentReference?: string;
  paymentInstructions?: string;
} {
  return {
    number,
    date: values.date,
    customer: {
      name: values.customerName,
      company: values.company,
      email: values.email,
      phone: values.phone,
      billingAddress: values.billingAddress,
    },
    siteAddress: values.siteAddress,
    projectTitle: values.projectTitle,
    items: values.items.map(itemFromForm),
    pricingMode: values.pricingMode,
    gstRate: Number(values.gstRate),
    discount: toDiscount(values.discountType, values.discountValue),
    notes: values.notes,
    terms: values.terms,
    paymentReference: values.paymentReference,
    paymentInstructions: values.paymentInstructions,
  };
}
const cents = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const discount = z.object({
  type: z.enum(["percentage", "fixed"]),
  value: z.number().finite().nonnegative(),
});
export const savedTotalsSchema = z.object({
  subtotalCents: cents,
  documentDiscountCents: cents,
  netCents: cents,
  gstCents: cents,
  totalCents: cents,
});
export const pdfRequestSchema = z.object({
  kind: z.enum(["invoice", "quotation"]),
  business: z.object({
    companyName: z.string().max(120),
    footerName: z.string().max(70),
    contactName: z.string().max(100).optional(),
    phone: z.string().max(40).optional(),
    email: z.string().max(150).optional(),
    address: z.string().max(500).optional(),
    gstNumber: z.string().max(30).optional(),
    bankName: z.string().max(50).optional(),
    accountName: z.string().max(120).optional(),
    accountNumber: z.string().max(40).optional(),
    footerMessage: z.string().max(140).optional(),
    quotationTerms: z.string().max(20000).optional(),
    invoiceTerms: z.string().max(20000).optional(),
  }),
  data: z.object({
    number: z.string().min(1).max(40),
    date,
    customer: z.object({
      name: z.string().trim().max(100),
      company: z.string().max(100).optional(),
      email: z.string().max(150).optional(),
      phone: z.string().max(40).optional(),
      billingAddress: z.string().max(300).optional(),
    }),
    siteAddress: z.string().max(300).optional(),
    projectTitle: z.string().max(160).optional(),
    items: z
      .array(
        z.object({
          lineId: z.string().min(1).max(200).optional(),
          parentLineId: z.string().min(1).max(200).optional(),
          addonGroupId: z.string().min(1).max(100).optional(),
          addonChoiceId: z.string().min(1).max(100).optional(),
          description: z.string().min(1).max(1200),
          catalogId: z.string().optional(),
          optionSelections: optionSelectionsSchema.optional(),
          colour: z.string().trim().max(80).optional(),
          quantity: decimal("quantity", true),
          unit: z.string().max(12).optional(),
          unitPriceCents: cents,
          discount: discount.optional(),
        }),
      )
      .min(1)
      .max(500),
    discount: discount.optional(),
    pricingMode: z.enum(["exclusive", "inclusive", "exempt"]),
    gstRate: z.number().min(0).max(100).optional(),
    notes: z.string().max(10000).optional(),
    terms: z.string().max(20000).optional(),
    dueDate: z.union([date, z.literal("")]).optional(),
    validUntil: z.union([date, z.literal("")]).optional(),
    paymentReference: z.string().max(100).optional(),
    paymentInstructions: z.string().max(4000).optional(),
    amountPaidCents: cents.optional(),
    savedTotals: savedTotalsSchema.optional(),
  }),
});
