import React from "react";
import { BusinessDocument } from "./layout";
import type { QuotationData, TemplateProps } from "./types";
export function QuotationPDF(props: TemplateProps<QuotationData>) {
  return <BusinessDocument {...props} kind="QUOTATION" />;
}
