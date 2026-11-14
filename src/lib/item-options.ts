import { z } from "zod";
import { Decimal } from "decimal.js";

const name = z.string().trim().min(1, "Enter a name.").max(80);
const id = z.string().min(1).max(100);
export const optionQuantitySchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,6})?$/, "Enter a valid quantity.")
  .refine((value) => Number.isFinite(Number(value)) && Number(value) > 0, "Enter a quantity above zero.");
export const optionPriceSchema = z.union([
  z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter an amount with up to 2 decimal places.")
    .refine((value) => Number(value) <= 100000000, "Amount is too large."),
  z.literal(""),
]);
export const optionGroupSchema = z
  .object({
    id,
    name,
    required: z.boolean(),
    pricing: z.enum(["base", "extra", "separate"]),
    unit: z.enum(["m", "m²", "each", "job", "hr"]).optional(),
    quantity: optionQuantitySchema.optional(),
    defaultChoiceId: z.string().max(100),
    choices: z
      .array(z.object({ id, name, price: optionPriceSchema }))
      .min(1, "Add at least one choice.")
      .max(50, "Use up to 50 choices per group."),
  })
  .superRefine((group, ctx) => {
    if (
      new Set(group.choices.map((choice) => choice.id)).size !==
      group.choices.length
    )
      ctx.addIssue({
        code: "custom",
        path: ["choices"],
        message: "Choice IDs must be unique.",
      });
    const names = new Set<string>();
    group.choices.forEach((choice, index) => {
      if (names.has(choice.name.toLowerCase()))
        ctx.addIssue({
          code: "custom",
          path: ["choices", index, "name"],
          message: "Choice names must be unique within this group.",
        });
      names.add(choice.name.toLowerCase());
    });
    if (
      group.defaultChoiceId &&
      !group.choices.some((choice) => choice.id === group.defaultChoiceId)
    )
      ctx.addIssue({
        code: "custom",
        path: ["defaultChoiceId"],
        message: "Choose an existing choice or clear the default.",
      });
  });
export const optionGroupsSchema = z
  .array(optionGroupSchema)
  .max(12, "Use up to 12 option groups.")
  .superRefine((groups, ctx) => {
    if (new Set(groups.map((group) => group.id)).size !== groups.length)
      ctx.addIssue({
        code: "custom",
        message: "Option group IDs must be unique.",
      });
    const names = new Set<string>();
    groups.forEach((group, index) => {
      if (names.has(group.name.toLowerCase()))
        ctx.addIssue({
          code: "custom",
          path: [index, "name"],
          message: "Use a different name for each option group.",
        });
      names.add(group.name.toLowerCase());
    });
    if (groups.filter((group) => group.pricing === "base").length > 1)
      ctx.addIssue({
        code: "custom",
        message:
          "Only one group can set the base unit price. Use extra charges for other groups.",
      });
  });
export const optionSelectionSchema = z
  .object({
    groupId: id,
    choiceId: id,
    name,
    value: name,
    pricing: z.literal("separate").optional(),
    quantity: optionQuantitySchema.optional(),
    unit: z.string().max(12).optional(),
    unitPrice: optionPriceSchema.optional(),
  })
  .superRefine((option, ctx) => {
    if (option.pricing === "separate") {
      if (!option.quantity)
        ctx.addIssue({
          code: "custom",
          path: ["quantity"],
          message: "Enter a quantity above zero.",
        });
      if (option.unitPrice === undefined || option.unitPrice === "")
        ctx.addIssue({
          code: "custom",
          path: ["unitPrice"],
          message: "Enter a price for this additional item.",
        });
    }
  });
export const optionSelectionsSchema = z
  .array(optionSelectionSchema)
  .max(12)
  .refine(
    (options) =>
      new Set(options.map((option) => option.groupId)).size === options.length,
    "Select one choice per group.",
  );
export type OptionGroup = z.infer<typeof optionGroupSchema>;
export type OptionSelection = z.infer<typeof optionSelectionsSchema>[number];

export function choiceSelection(
  group: OptionGroup,
  choiceId: string,
): OptionSelection | undefined {
  const choice = group.choices.find((choice) => choice.id === choiceId);
  if (!choice) return undefined;
  return {
    groupId: group.id,
    choiceId: choice.id,
    name: group.name,
    value: choice.name,
    ...(group.pricing === "separate"
      ? {
          pricing: "separate" as const,
          quantity: group.quantity || "1",
          unit: group.unit || "each",
          unitPrice: choice.price,
        }
      : {}),
  };
}
export function defaultSelections(groups: OptionGroup[]): OptionSelection[] {
  return groups.flatMap((group) => {
    const selection = choiceSelection(group, group.defaultChoiceId);
    return selection ? [selection] : [];
  });
}
export function configuredPrice(
  base: string,
  groups: OptionGroup[],
  selections: OptionSelection[],
): string {
  let unitPrice = base;
  let extra = new Decimal(0);
  for (const group of groups) {
    const selected = selections.find((option) => option.groupId === group.id);
    if (group.pricing === "separate" || selected?.pricing === "separate")
      continue;
    const choice = group.choices.find(
      (choice) => choice.id === selected?.choiceId,
    );
    if (!choice || choice.price === "") continue;
    if (group.pricing === "base") unitPrice = choice.price;
    else extra = extra.plus(choice.price);
  }
  if (unitPrice === "" || extra.isZero()) return unitPrice;
  return new Decimal(unitPrice).plus(extra).toFixed(2);
}
