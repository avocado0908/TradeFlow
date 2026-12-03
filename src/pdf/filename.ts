import type { DocumentData } from "./types";

function filenamePart(value: string) {
  return value
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/g, "");
}

export function documentPDFFilename(
  kind: "invoice" | "quotation",
  data: Pick<DocumentData, "number" | "siteAddress">,
) {
  const number = filenamePart(data.number) || "Document";
  const siteAddress = filenamePart(data.siteAddress ?? "").slice(0, 120);
  return `TradeFlow_${kind === "invoice" ? "Invoice" : "Quotation"}_${number}${siteAddress ? `_${siteAddress}` : ""}.pdf`;
}
