import { z } from "zod";
import { itemFormSchema, type ItemValues } from "./validation";

export const showerColours = [
  "Silver",
  "Black",
  "Gunmetal",
  "Brushed Nickel",
  "Bronze",
  "Gold",
];
export function parseColourOptions(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((colour) => colour.trim())
    .filter(Boolean);
}
const colourOptionsSchema = z
  .array(z.string().trim().min(1).max(80))
  .max(50, "Use up to 50 colour options.")
  .refine(
    (options) =>
      new Set(options.map((colour) => colour.toLowerCase())).size ===
      options.length,
    "Remove duplicate colours.",
  );
export const catalogFormSchema = z.object({
  type: z.enum(["service", "item"]),
  description: itemFormSchema.shape.description,
  colour: itemFormSchema.shape.colour,
  colourOptions: colourOptionsSchema.optional(),
  quantity: itemFormSchema.shape.quantity,
  unit: z.enum(["", "m", "m²", "each", "job", "hr"]),
  unitPrice: z.union([itemFormSchema.shape.unitPrice, z.literal("")]),
});
export const catalogSettingsSchema = catalogFormSchema
  .omit({ colourOptions: true })
  .extend({
    colourOptionsText: z.string().max(5000),
  })
  .superRefine((values, ctx) => {
    const options = parseColourOptions(values.colourOptionsText);
    const result = colourOptionsSchema.safeParse(options);
    if (!result.success)
      ctx.addIssue({
        code: "custom",
        path: ["colourOptionsText"],
        message: result.error.issues[0].message,
      });
    if (values.colour && !options.includes(values.colour))
      ctx.addIssue({
        code: "custom",
        path: ["colour"],
        message:
          "Choose a default from this service’s colour options, or leave it blank.",
      });
  });
export type CatalogSettingsValues = z.infer<typeof catalogSettingsSchema>;
export type CatalogValues = z.infer<typeof catalogFormSchema>;
export type CatalogEntry = CatalogValues & { id: string };
export const catalogSchema = z
  .array(catalogFormSchema.extend({ id: z.string().min(1) }))
  .refine(
    (entries) =>
      new Set(entries.map((entry) => entry.id)).size === entries.length,
  );

export function defaultCatalog(): CatalogEntry[] {
  return [
    "Frameless Shower Glass",
    "Sliding Shower Glass",
    "Walk-in Shower Glass",
    "Glass Balustrade",
    "Pool Glass Fence",
    "Stair Glass",
    "Handrails",
    "Installation Labour",
    "Custom Glasswork",
  ].map((description, index) => ({
    id: `service-${index + 1}`,
    type: "service",
    description,
    colourOptions: index === 0 ? [...showerColours] : [],
    quantity: "1",
    unit: "",
    unitPrice: "",
  }));
}

// Workspaces saved before the catalogue existed retain the original suggestions.
export function loadCatalog(value: unknown): CatalogEntry[] {
  if (value === undefined) return defaultCatalog();
  return catalogSchema.parse(value).map((entry) => {
    if (entry.colourOptions !== undefined) return entry;
    const options = /frameless.*shower/i.test(entry.description)
      ? [...showerColours]
      : [];
    if (entry.colour && !options.includes(entry.colour))
      options.push(entry.colour);
    return { ...entry, colourOptions: options };
  });
}

export function catalogItem(entry: CatalogEntry): ItemValues {
  return {
    catalogId: entry.id,
    description: entry.description,
    colour: entry.colour ?? "",
    quantity: entry.quantity,
    unit: entry.unit,
    unitPrice: entry.unitPrice,
    discountType: "none",
    discountValue: "0",
  };
}
