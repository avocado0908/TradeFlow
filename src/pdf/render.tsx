import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { prepareDocument } from "./layout";
import { InvoicePDF } from "./invoice";
import { QuotationPDF } from "./quotation";
import { documentPDFFilename } from "./filename";
import type { InvoiceData, QuotationData, BusinessSettings } from "./types";
/** Server-only. Call after authorization, loading an immutable document/business snapshot. */
export async function generatePDF(
  kind: "invoice" | "quotation",
  data: InvoiceData | QuotationData,
  business: BusinessSettings,
) {
  prepareDocument({
    data,
    business,
    kind: kind === "invoice" ? "INVOICE" : "QUOTATION",
  });
  const props = { data, business };
  const buffer = await renderToBuffer(
    kind === "invoice" ? (
      <InvoicePDF {...props} />
    ) : (
      <QuotationPDF {...props} />
    ),
  );
  return {
    buffer,
    filename: documentPDFFilename(kind, data),
    contentType: "application/pdf" as const,
  };
}
