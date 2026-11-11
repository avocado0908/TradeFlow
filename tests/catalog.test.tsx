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
