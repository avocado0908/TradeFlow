import React from "react";
import { pdf } from "@react-pdf/renderer";
import { prepareDocument } from "./layout";
import { InvoicePDF } from "./invoice";
import { QuotationPDF } from "./quotation";
import type { BusinessSettings, InvoiceData, QuotationData } from "./types";
/** All document data stays in the browser. */
export async function generateBrowserPDF(
  kind: "invoice" | "quotation",
  data: InvoiceData & QuotationData,
  business: BusinessSettings,
) {
  const props = { data, business };
  prepareDocument({
    ...props,
    kind: kind === "invoice" ? "INVOICE" : "QUOTATION",
  });
  return pdf(
    kind === "invoice" ? (
      <InvoicePDF {...props} />
    ) : (
      <QuotationPDF {...props} />
    ),
  ).toBlob();
}
