import { test } from "node:test";
import assert from "node:assert/strict";
import {
  configuredPrice,
  defaultSelections,
  optionGroupsSchema,
  type OptionGroup,
} from "../src/lib/item-options";
import {
  catalogItem,
  catalogOptionGroups,
  defaultCatalog,
  loadCatalog,
} from "../src/lib/catalog";
import {
  itemFromForm,
  itemFormSchema,
  pdfRequestSchema,
} from "../src/lib/validation";
import { itemDescription } from "../src/lib/item-description";
import { calculate } from "../src/pdf/calculate";
import { createWorkspace } from "../src/lib/demo-data";

const groups: OptionGroup[] = [
  {
    id: "frame",
    name: "Frame colour",
    required: true,
    pricing: "base",
    defaultChoiceId: "black",
    choices: [
      { id: "black", name: "Black", price: "950.50" },
      { id: "silver", name: "Silver", price: "" },
      { id: "free", name: "Included", price: "0" },
    ],
  },
  {
    id: "glass",
    name: "Glass",
    required: true,
    pricing: "extra",
    defaultChoiceId: "clear",
    choices: [
      { id: "clear", name: "Clear", price: "0" },
      { id: "frosted", name: "Frosted", price: "125.25" },
    ],
  },
];
const entry = {
  ...defaultCatalog()[0],
  description: "Fence glass",
  unitPrice: "900",
  optionGroups: groups,
};

test("fence selections combine a frame price and glass extra with precise money", () => {
  const defaults = defaultSelections(groups);
  assert.equal(configuredPrice(entry.unitPrice, groups, defaults), "950.50");
  const frosted = [
    ...defaults.filter((option) => option.groupId !== "glass"),
    { groupId: "glass", choiceId: "frosted", name: "Glass", value: "Frosted" },
  ];
  assert.equal(configuredPrice(entry.unitPrice, groups, frosted), "1075.75");
  assert.equal(
    configuredPrice(entry.unitPrice, groups, [
      {
        groupId: "frame",
        choiceId: "silver",
        name: "Frame colour",
        value: "Silver",
      },
    ]),
    "900",
  );
  assert.equal(
    configuredPrice(entry.unitPrice, groups, [
      {
        groupId: "frame",
        choiceId: "free",
        name: "Frame colour",
        value: "Included",
      },
    ]),
    "0",
  );
  assert.equal(
    configuredPrice("", [groups[1]], frosted),
    "",
    "an unknown base must not become just an extra charge",
  );
  assert.equal(configuredPrice("900", groups, []), "900");
});

test("legacy colours and prices become editable groups without losing default choices", () => {
  const old = {
    ...defaultCatalog()[0],
    colour: "Gunmetal",
    colourPrices: [{ colour: "Gunmetal", unitPrice: "1250.50" }],
  };
  const migratedGroups = catalogOptionGroups(old);
  assert.equal(migratedGroups.length, 1);
  assert.equal(migratedGroups[0].name, "Colour");
  assert.equal(
    configuredPrice(
      old.unitPrice,
      migratedGroups,
      defaultSelections(migratedGroups),
    ),
    "1250.50",
  );
  assert.equal(catalogItem(old).unitPrice, "1250.50");
  assert.equal(
    itemDescription(catalogItem(old)),
    "Frameless Shower Glass - Gunmetal",
  );
  assert.deepEqual(
    catalogOptionGroups({ ...old, optionGroups: [] }),
    [],
    "explicitly removed groups stay removed",
  );
});

test("choices remain connected when renamed or reordered and document snapshots stay unchanged", () => {
  const values = catalogItem(entry);
  const line = itemFromForm(values);
  assert.equal(itemFormSchema.safeParse(values).success, true);
  assert.equal(
    itemDescription(line),
    "Fence glass - Frame colour: Black, Glass: Clear",
  );
  const modified = structuredClone(entry);
  modified.optionGroups[0].choices[0].name = "Matte Black";
  modified.optionGroups[0].choices[0].price = "1500";
  modified.optionGroups[0].choices.reverse();
  assert.equal(
    defaultSelections(modified.optionGroups)[0].value,
    "Matte Black",
  );
  assert.equal(line.unitPriceCents, 95050);
  assert.equal(line.optionSelections?.[0].value, "Black");
  const payload = {
    kind: "invoice",
    business: createWorkspace().business,
    data: {
      number: "INV-OPTIONS",
      date: "2026-11-12",
      customer: { name: "Test" },
      pricingMode: "exclusive",
      items: [line],
    },
  };
  const parsed = pdfRequestSchema.parse(payload);
  assert.equal(parsed.data.items[0].optionSelections?.length, 2);
  assert.equal(calculate(parsed.data).totalCents, 109308);
  assert.deepEqual(
    loadCatalog(JSON.parse(JSON.stringify([entry])))[0].optionGroups,
    entry.optionGroups,
  );
});

test("option groups validate duplicate names, base prices, defaults and malformed choices", () => {
  assert.equal(optionGroupsSchema.safeParse(groups).success, true);
  assert.equal(
    optionGroupsSchema.safeParse([groups[0], { ...groups[1], pricing: "base" }])
      .success,
    false,
  );
  assert.equal(
    optionGroupsSchema.safeParse([{ ...groups[0], defaultChoiceId: "missing" }])
      .success,
    false,
  );
  assert.equal(
    optionGroupsSchema.safeParse([{ ...groups[0], choices: [] }]).success,
    false,
  );
  assert.equal(
    optionGroupsSchema.safeParse([
      {
        ...groups[0],
        choices: [
          { id: "a", name: "Black", price: "1" },
          { id: "b", name: "black", price: "2" },
        ],
      },
    ]).success,
    false,
  );
  assert.equal(
    optionGroupsSchema.safeParse([
      { ...groups[0], choices: [{ id: "a", name: "Black", price: "-1" }] },
    ]).success,
    false,
  );
  assert.equal(
    optionGroupsSchema.safeParse([
      { ...groups[0], choices: [{ id: "a", name: "Black", price: "1.001" }] },
    ]).success,
    false,
  );
  assert.equal(
    optionGroupsSchema.safeParse([
      groups[0],
      { ...groups[1], name: "frame COLOUR" },
    ]).success,
    false,
  );
});
