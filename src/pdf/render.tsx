import React from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { prepareDocument } from "./layout";
import { InvoicePDF } from "./invoice";
import { QuotationPDF } from "./quotation";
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
    logo: "",
    kind: kind === "invoice" ? "INVOICE" : "QUOTATION",
  });
  const bytes = await readFile(join(process.cwd(), "assets/jpglass-logo.png"));
  const logo = `data:image/png;base64,${bytes.toString("base64")}`;
  const props = { data, business, logo };
  const buffer = await renderToBuffer(
    kind === "invoice" ? (
      <InvoicePDF {...props} />
    ) : (
      <QuotationPDF {...props} />
    ),
  );
  const number = data.number.replace(/[^a-zA-Z0-9_-]/g, "_");
  return {
    buffer,
    filename: `JPGlass_${kind === "invoice" ? "Invoice" : "Quotation"}_${number}.pdf`,
    contentType: "application/pdf" as const,
  };
}
