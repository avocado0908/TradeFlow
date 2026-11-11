import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalogFormSchema,
  catalogItem,
  defaultCatalog,
  loadCatalog,
} from "../src/lib/catalog";
import { createWorkspace } from "../src/lib/demo";
import { itemFormSchema, itemFromForm } from "../src/lib/validation";

test("legacy workspaces receive independent suggestions while an empty catalogue stays empty", () => {
  const migrated = loadCatalog(undefined);
  assert.equal(migrated.length, 9);
  assert.equal(migrated[0].description, "Frameless Shower Glass");
  migrated[0].description = "Changed";
  assert.notEqual(loadCatalog(undefined)[0].description, "Changed");
  assert.deepEqual(loadCatalog([]), []);
  assert.deepEqual(createWorkspace(true).catalog, []);
});

test("catalogue allows an unset price but rejects invalid quantities and prices", () => {
  const entry = defaultCatalog()[0];
  assert.equal(catalogFormSchema.safeParse(entry).success, true);
  for (const patch of [
    { description: "   " },
    { quantity: "0" },
    { quantity: "-1" },
    { unitPrice: "-1" },
    { unitPrice: "1.001" },
    { unitPrice: "abc" },
    { unitPrice: "100000001" },
    { type: "unknown" },
    { unit: "invalid" },
  ]) {
    assert.equal(
      catalogFormSchema.safeParse({ ...entry, ...patch }).success,
      false,
      JSON.stringify(patch),
    );
  }
  assert.equal(
    catalogFormSchema.safeParse({ ...entry, unitPrice: "0" }).success,
    true,
  );
});

test("catalogue defaults create precise document lines and remain independent of catalogue edits", () => {
  const entry = {
    ...defaultCatalog()[0],
    quantity: "2.5",
    unit: "m" as const,
    unitPrice: "19.99",
  };
  const values = catalogItem(entry);
  assert.equal(itemFormSchema.safeParse(values).success, true);
  const line = itemFromForm(values);
  assert.equal(line.unitPriceCents, 1999);
  assert.equal(line.quantity, "2.5");
  assert.equal(line.unit, "m");
  entry.description = "Changed";
  entry.unitPrice = "100";
  assert.equal(line.description, "Frameless Shower Glass");
  assert.equal(line.unitPriceCents, 1999);
  assert.equal(
    itemFormSchema.safeParse(catalogItem(defaultCatalog()[0])).success,
    false,
  );
});

test("catalogue survives storage round trips and rejects malformed or duplicate saved entries", () => {
  const entries = defaultCatalog();
  assert.deepEqual(loadCatalog(JSON.parse(JSON.stringify(entries))), entries);
  assert.throws(() => loadCatalog(null));
  assert.throws(() => loadCatalog([{ ...entries[0], quantity: "invalid" }]));
  assert.throws(() => loadCatalog([entries[0], entries[0]]));
});

test("optional catalogue colours carry into document lines without changing the base description", async () => {
  const { itemDescription } = await import("../src/lib/item-description");
  const values = catalogFormSchema.parse({
    ...defaultCatalog()[1],
    colour: " Gunmetal ",
    unitPrice: "1200.50",
  });
  const line = itemFromForm(catalogItem({ ...values, id: "gunmetal" }));
  assert.equal(line.description, "Sliding Shower Glass");
  assert.equal(line.colour, "Gunmetal");
  assert.equal(itemDescription(line), "Sliding Shower Glass - Gunmetal");
  assert.equal(
    itemDescription({ ...line, colour: "" }),
    "Sliding Shower Glass",
  );
  assert.equal(
    itemDescription({ ...line, colour: "   " }),
    "Sliding Shower Glass",
  );
  assert.equal(
    itemDescription({ description: "Sliding Shower Glass" }),
    "Sliding Shower Glass",
  );
  assert.equal(
    catalogFormSchema.safeParse({ ...values, colour: "x".repeat(81) }).success,
    false,
  );
});

test("colour options belong to each service and survive saving without replacing explicit empty lists", () => {
  const [frameless, sliding] = defaultCatalog();
  assert.deepEqual(frameless.colourOptions, [
    "Silver",
    "Black",
    "Gunmetal",
    "Brushed Nickel",
    "Bronze",
    "Gold",
  ]);
  assert.deepEqual(sliding.colourOptions, []);
  const customised = {
    ...sliding,
    colourOptions: ["White", "Black"],
    colour: "White",
  };
  const reloaded = loadCatalog(
    JSON.parse(JSON.stringify([frameless, customised])),
  );
  assert.deepEqual(reloaded[1].colourOptions, ["White", "Black"]);
  assert.equal(catalogItem(reloaded[1]).colour, "White");
  assert.equal(catalogItem(reloaded[1]).catalogId, sliding.id);
  assert.equal(catalogItem(reloaded[0]).colour, "");
  assert.deepEqual(
    loadCatalog([{ ...frameless, colourOptions: [] }])[0].colourOptions,
    [],
  );
});

test("older catalogues gain shower colour options while preserving custom colours", () => {
  const { colourOptions, ...legacy } = defaultCatalog()[0];
  const migrated = loadCatalog([{ ...legacy, colour: "White" }])[0];
  assert.deepEqual(migrated.colourOptions, [...colourOptions!, "White"]);
  assert.deepEqual(
    loadCatalog([
      { ...legacy, description: "Handrails", colour: "Polished" },
    ])[0].colourOptions,
    ["Polished"],
  );
});

test("settings accepts service-specific colour lists and validates defaults and duplicate names", async () => {
  const { catalogSettingsSchema, parseColourOptions } =
    await import("../src/lib/catalog");
  const settings = {
    ...defaultCatalog()[0],
    colourOptionsText: "Silver, Black\nGunmetal\nBrushed Nickel\nBronze\nGold",
    colour: "Gunmetal",
  };
  assert.equal(catalogSettingsSchema.safeParse(settings).success, true);
  assert.deepEqual(parseColourOptions(" Silver, Black\n Gunmetal\n\n"), [
    "Silver",
    "Black",
    "Gunmetal",
  ]);
  assert.equal(
    catalogSettingsSchema.safeParse({ ...settings, colour: "White" }).success,
    false,
  );
  assert.equal(
    catalogSettingsSchema.safeParse({
      ...settings,
      colourOptionsText: "Black, black",
    }).success,
    false,
  );
  assert.equal(
    catalogSettingsSchema.safeParse({
      ...settings,
      colourOptionsText: "x".repeat(81),
    }).success,
    false,
  );
  assert.equal(
    catalogSettingsSchema.safeParse({
      ...settings,
      colourOptionsText: "",
      colour: "",
    }).success,
    true,
  );
});
