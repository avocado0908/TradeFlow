import { z } from "zod";
import { itemFormSchema, type ItemValues } from "./validation";

export const catalogFormSchema = z.object({
  type: z.enum(["service", "item"]),
  description: itemFormSchema.shape.description,
  quantity: itemFormSchema.shape.quantity,
  unit: z.enum(["", "m", "m²", "each", "job", "hr"]),
  unitPrice: z.union([itemFormSchema.shape.unitPrice, z.literal("")]),
});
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
    quantity: "1",
    unit: "",
    unitPrice: "",
  }));
}

// Workspaces saved before the catalogue existed retain the original suggestions.
export function loadCatalog(value: unknown): CatalogEntry[] {
  return value === undefined ? defaultCatalog() : catalogSchema.parse(value);
}

export function catalogItem(entry: CatalogEntry): ItemValues {
  return {
    description: entry.description,
    quantity: entry.quantity,
    unit: entry.unit,
    unitPrice: entry.unitPrice,
    discountType: "none",
    discountValue: "0",
  };
}
