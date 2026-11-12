import { z } from "zod";
import { itemFormSchema, type ItemValues } from "./validation";
import {
  optionGroupsSchema,
  configuredPrice,
  defaultSelections,
  type OptionGroup,
} from "./item-options";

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
const optionalPrice = z.union([itemFormSchema.shape.unitPrice, z.literal("")]);
const colourPricesSchema = z
  .array(
    z.object({
      colour: z.string().trim().min(1).max(80),
      unitPrice: optionalPrice,
    }),
  )
  .max(50)
  .refine(
    (prices) =>
      new Set(prices.map((price) => price.colour.toLowerCase())).size ===
      prices.length,
    "Remove duplicate colour prices.",
  );
export const catalogFormSchema = z.object({
  optionGroups: optionGroupsSchema.optional(),
  type: z.enum(["service", "item"]),
  description: itemFormSchema.shape.description,
  colour: itemFormSchema.shape.colour,
  colourOptions: colourOptionsSchema.optional(),
  colourPrices: colourPricesSchema.optional(),
  quantity: itemFormSchema.shape.quantity,
  unit: z.enum(["", "m", "m²", "each", "job", "hr"]),
  unitPrice: optionalPrice,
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
  const groups = catalogOptionGroups(entry);
  const optionSelections = defaultSelections(groups);
  return {
    catalogId: entry.id,
    description: entry.description,
    colour: entry.colour ?? "",
    quantity: entry.quantity,
    unit: entry.unit,
    optionSelections,
    unitPrice: configuredPrice(entry.unitPrice, groups, optionSelections),
    discountType: "none",
    discountValue: "0",
  };
}

export function catalogOptionGroups(entry: CatalogEntry): OptionGroup[] {
  if (entry.optionGroups !== undefined) return entry.optionGroups;
  const colours = entry.colourOptions ?? [];
  if (!colours.length && !entry.colour) return [];
  const values =
    entry.colour && !colours.includes(entry.colour)
      ? [...colours, entry.colour]
      : colours;
  return [
    {
      id: "legacy-colour",
      name: "Colour",
      required: false,
      pricing: "base",
      defaultChoiceId: entry.colour
        ? `legacy-${values.indexOf(entry.colour)}`
        : "",
      choices: values.map((name, index) => ({
        id: `legacy-${index}`,
        name,
        price:
          entry.colourPrices?.find((price) => price.colour === name)
            ?.unitPrice ?? "",
      })),
    },
  ];
}

export function catalogUnitPrice(entry: CatalogEntry, colour: string): string {
  const price = colour
    ? entry.colourPrices?.find((price) => price.colour === colour)?.unitPrice
    : undefined;
  return price !== undefined && price !== "" ? price : entry.unitPrice;
}
