import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import {
  catalogItem,
  loadCatalog,
  type CatalogEntry,
} from "../src/lib/catalog";
import { configuredPrice, optionGroupsSchema } from "../src/lib/item-options";
import {
  expandAdditionalItems,
  removeItemGroup,
  replaceItemGroup,
  restoreAddonSelections,
} from "../src/lib/additional-items";
import {
  itemFormSchema,
  itemFromForm,
  pdfRequestSchema,
} from "../src/lib/validation";
import { itemDescription } from "../src/lib/item-description";
import { calculate } from "../src/pdf/calculate";
import { createWorkspace } from "../src/lib/demo-data";
import { parseCloudSnapshot } from "./support/legacy-supabase-repository";

export const handrail: CatalogEntry = {
  id: "handrail",
  type: "service",
  description: "Handrail",
  quantity: "5",
  unit: "m",
  unitPrice: "100",
  colourOptions: [],
  optionGroups: [
    {
      id: "colour",
      name: "Colour",
      pricing: "base",
      required: true,
      defaultChoiceId: "black",
      choices: [{ id: "black", name: "Black", price: "100" }],
    },
    {
      id: "fitting",
      name: "Fitting",
      pricing: "separate",
      unit: "each",
      quantity: "4",
      required: true,
      defaultChoiceId: "bracket",
      choices: [
        { id: "bracket", name: "Wall bracket", price: "20" },
        { id: "cap", name: "End cap", price: "12.50" },
      ],
    },
  ],
};
function data(items = expandAdditionalItems(catalogItem(handrail), "rail-1")) {
  return {
    number: "INV-1001",
    date: "2026-11-14",
    customer: { name: "Test Customer" },
    siteAddress: "10 Example Street",
    pricingMode: "exclusive" as const,
    items: items.map(itemFromForm),
  };
}
test("handrail metres and fittings each use independent quantities and GST", () => {
  const item = catalogItem(handrail);
  assert.equal(itemFormSchema.safeParse(item).success, true);
  assert.equal(
    configuredPrice(
      handrail.unitPrice,
      handrail.optionGroups!,
      item.optionSelections!,
    ),
    "100",
  );
  const lines = expandAdditionalItems(item, "rail-1");
  assert.deepEqual(
    lines.map((line) => [line.quantity, line.unit, line.unitPrice]),
    [
      ["5", "m", "100"],
      ["4", "each", "20"],
    ],
  );
  assert.equal(itemDescription(lines[0]), "Handrail - Black");
  assert.equal(itemDescription(lines[1]), "Fitting: Wall bracket - Handrail");
  const totals = calculate(data(lines));
  assert.equal(totals.lines[0].grossCents, 50000);
  assert.equal(totals.lines[1].grossCents, 8000);
  assert.equal(totals.netCents, 58000);
  assert.equal(totals.gstCents, 8700);
  assert.equal(totals.totalCents, 66700);
  assert.deepEqual(
    loadCatalog(JSON.parse(JSON.stringify([handrail])))[0],
    handrail,
  );
  const parsed = pdfRequestSchema.parse({
    kind: "invoice",
    business: createWorkspace().business,
    data: data(lines),
  });
  assert.equal(parsed.data.items[1].parentLineId, "rail-1");
  assert.equal(parsed.data.items[0].optionSelections?.[1].quantity, "4");
});

test("editing the main service preserves independent fitting edits and never duplicates add-ons", () => {
  const lines = expandAdditionalItems(catalogItem(handrail), "rail-1");
  lines[1] = {
    ...lines[1],
    quantity: "6",
    unitPrice: "22",
    discountType: "percentage",
    discountValue: "10",
    description: "Custom bracket description",
  };
  const restored = restoreAddonSelections(
    { ...lines[0], quantity: "7.5" },
    lines,
  );
  let result = replaceItemGroup(lines, 0, restored, "rail-1");
  assert.equal(result.length, 2);
  assert.deepEqual(
    [
      result[1].quantity,
      result[1].unitPrice,
      result[1].discountValue,
      result[1].description,
    ],
    ["6", "22", "10", "Custom bracket description"],
  );
  assert.equal(calculate(data(result)).lines[1].totalCents, 11880);
  result = replaceItemGroup(
    result,
    0,
    restoreAddonSelections(result[0], result),
    "rail-1",
  );
  assert.equal(result.length, 2);
  const second = expandAdditionalItems(catalogItem(handrail), "rail-2");
  const all = [...result, ...second];
  assert.deepEqual(
    removeItemGroup(all, 0).map((line) => line.lineId),
    second.map((line) => line.lineId),
  );
  const removedFitting = removeItemGroup(all, 1);
  assert.equal(removedFitting.length, 3);
  assert.equal(
    restoreAddonSelections(
      removedFitting[0],
      removedFitting,
    ).optionSelections?.some((option) => option.pricing === "separate"),
    false,
  );
  const changed = structuredClone(result[0]);
  changed.optionSelections![1] = {
    ...changed.optionSelections![1],
    choiceId: "cap",
    value: "End cap",
    unitPrice: "12.50",
    quantity: "2",
  };
  const replaced = replaceItemGroup(all, 0, changed, "rail-1");
  assert.equal(replaced.length, 4);
  assert.equal(replaced[1].description, "Fitting: End cap - Handrail");
  assert.equal(replaced[1].quantity, "2");
  assert.equal(replaced[2].lineId, "rail-2");
});

test("additional-item quantities and prices reject incomplete or invalid selections", () => {
  assert.equal(
    optionGroupsSchema.safeParse(handrail.optionGroups).success,
    true,
  );
  for (const quantity of ["0", "-1", "bad"]) {
    const item = catalogItem(handrail);
    item.optionSelections![1].quantity = quantity;
    assert.equal(itemFormSchema.safeParse(item).success, false);
  }
  for (const price of ["", "-20", "1.001"]) {
    const item = catalogItem(handrail);
    item.optionSelections![1].unitPrice = price;
    assert.equal(itemFormSchema.safeParse(item).success, false);
  }
  const optional = catalogItem({
    ...handrail,
    optionGroups: handrail.optionGroups!.map((group) =>
      group.id === "fitting"
        ? { ...group, required: false, defaultChoiceId: "" }
        : group,
    ),
  });
  assert.equal(expandAdditionalItems(optional, "rail-1").length, 1);
});

test("separate item configuration and line links persist in the existing cloud database", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`,
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/202611110001_shared_workspace.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const actor = randomUUID();
    await db.exec(
      `insert into auth.users values('${actor}');insert into public.jp_staff values('${actor}','00000000-0000-0000-0000-000000000001','admin',true);`,
    );
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      actor,
    ]);
    await db.exec("set role authenticated");
    const workspace = createWorkspace(true);
    workspace.catalog = [handrail];
    workspace.documents = [
      {
        id: "rail-job",
        kind: "invoice",
        status: "draft",
        data: data(),
        payments: [],
        business: workspace.business,
        createdAt: "2026-11-14T00:00:00Z",
      },
    ];
    const save = async (state: typeof workspace, revision: number) =>
      parseCloudSnapshot(
        (
          await db.query<{ result: unknown }>(
            "select public.jp_save_workspace($1::jsonb,$2::bigint,$3::uuid,false) result",
            [JSON.stringify(state), revision, randomUUID()],
          )
        ).rows[0].result,
      );
    let saved = await save(workspace, 0);
    assert.deepEqual(
      saved.workspace.catalog[0].optionGroups,
      handrail.optionGroups,
    );
    assert.equal(
      saved.workspace.documents[0].data.items[1].parentLineId,
      "rail-1",
    );
    assert.equal(
      saved.workspace.documents[0].data.savedTotals?.totalCents,
      66700,
    );
    saved.workspace.documents[0].status = "sent";
    saved = await save(saved.workspace, saved.revision);
    saved.workspace.documents[0].payments = [
      {
        id: "payment",
        date: "2026-11-14",
        amountCents: 10000,
        reference: "Deposit",
      },
    ];
    saved = await save(saved.workspace, saved.revision);
    assert.equal(saved.workspace.documents[0].data.items[1].quantity, "4");
    assert.equal(saved.workspace.documents[0].data.items[1].unit, "each");
    assert.equal(
      saved.workspace.documents[0].data.items[1].addonChoiceId,
      "bracket",
    );
    assert.equal(
      saved.workspace.documents[0].data.savedTotals?.totalCents,
      66700,
    );
  } finally {
    await db.close();
  }
});
