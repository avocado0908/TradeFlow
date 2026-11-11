import React from "react";
import { BusinessDocument } from "./layout";
import type { InvoiceData, TemplateProps } from "./types";
export function InvoicePDF(props: TemplateProps<InvoiceData>) {
  return <BusinessDocument {...props} kind="INVOICE" />;
}
