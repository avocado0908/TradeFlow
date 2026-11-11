import { mkdir, writeFile } from "node:fs/promises";
import { generatePDF } from "../src/pdf/render.js";
import { referenceBusiness } from "../src/pdf/business-settings.js";
import type { InvoiceData } from "../src/pdf/types.js";
// Customer and project details are sample inputs from the supplied invoice, not business defaults.
export const sample: InvoiceData = {
  number: "INV-0001",
  date: "2026-10-31",
  customer: { name: "Shanvi Enterprise Limited" },
  siteAddress: "34 Pokapu St",
  projectTitle: "POOL FENCE GLASS",
  pricingMode: "exclusive",
  items: [
    {
      description: "Black pool base fence glass - Black capping",
      quantity: "9",
      unit: "m",
      unitPriceCents: 44000,
    },
  ],
  notes:
    "Sample preview using the supplied project details. All amounts are calculated from quantity and unit rate. Currency: NZD.",
};
await mkdir("output/pdf", { recursive: true });
for (const kind of ["invoice", "quotation"] as const) {
  const data = {
    ...sample,
    number: kind === "invoice" ? "INV-0001" : "QUO-0001",
  };
  const { buffer, filename } = await generatePDF(kind, data, referenceBusiness);
  await writeFile(`output/pdf/${filename}`, buffer);
}
const long: InvoiceData = {
  ...sample,
  number: "INV-MULTIPAGE",
  dueDate: "2026-11-30",
  amountPaidCents: 10000,
  paymentReference: "INV-MULTIPAGE",
  discount: { type: "percentage", value: 5 },
  items: Array.from({ length: 42 }, (_, i) => ({
    description: `Item ${i + 1}: Black pool base fence glass - Black capping. Glass fabrication and installation as specified for this project.`,
    quantity: "2.5",
    unit: "m",
    unitPriceCents: 44000,
    discount:
      i % 3 === 0 ? { type: "percentage" as const, value: 10 } : undefined,
  })),
  terms: Array.from(
    { length: 20 },
    (_, i) =>
      `Test paragraph ${i + 1}. Layout verification only. This is sample text, not JP Glass business terms.`,
  ).join("\n\n"),
};
const { buffer, filename } = await generatePDF(
  "invoice",
  long,
  referenceBusiness,
);
await writeFile(`output/pdf/${filename}`, buffer);
