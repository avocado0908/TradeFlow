import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate } from "../src/pdf/calculate.js";
import { generatePDF } from "../src/pdf/render.js";
import { referenceBusiness } from "../src/pdf/business-settings.js";
import { displayDate } from "../src/pdf/layout.js";
import type { DocumentData } from "../src/pdf/types.js";
const base: DocumentData = {
  number: "TEST",
  date: "2026-11-11",
  customer: { name: "Test" },
  pricingMode: "exclusive",
  items: [
    {
      description: "Glass",
      quantity: "2.5",
      unitPriceCents: 44000,
      discount: { type: "percentage", value: 10 },
    },
  ],
  discount: { type: "fixed", value: 9000 },
};
test("fractional quantity, line discount, document discount, GST in order", () => {
  const c = calculate(base);
  assert.equal(c.lines[0].totalCents, 99000);
  assert.equal(c.netCents, 90000);
  assert.equal(c.gstCents, 13500);
  assert.equal(c.totalCents, 103500);
});
test("inclusive and exempt GST", () => {
  const data = {
    ...base,
    items: [{ description: "Glass", quantity: "1", unitPriceCents: 11500 }],
    discount: undefined,
  };
  assert.equal(calculate({ ...data, pricingMode: "inclusive" }).gstCents, 1500);
  assert.equal(
    calculate({ ...data, pricingMode: "inclusive" }).totalCents,
    11500,
  );
  assert.equal(calculate({ ...data, pricingMode: "exempt" }).gstCents, 0);
});
test("half cents use consistent half-up rounding", () => {
  const c = calculate({
    ...base,
    discount: undefined,
    items: [{ description: "Glass", quantity: "0.5", unitPriceCents: 1 }],
  });
  assert.equal(c.totalCents, 1);
  assert.equal(c.subtotalCents, 1);
});
test("invalid discounts, money, quantities, stale snapshots rejected", () => {
  assert.throws(() =>
    calculate({ ...base, discount: { type: "percentage", value: 101 } }),
  );
  assert.throws(() =>
    calculate({ ...base, discount: { type: "fixed", value: 999999 } }),
  );
  assert.throws(() =>
    calculate({
      ...base,
      items: [{ description: "Glass", quantity: "-1", unitPriceCents: 100 }],
    }),
  );
  assert.throws(() =>
    calculate({
      ...base,
      items: [{ description: "Glass", quantity: "1", unitPriceCents: 1.1 }],
    }),
  );
  assert.throws(() =>
    calculate({
      ...base,
      savedTotals: {
        subtotalCents: 1,
        documentDiscountCents: 0,
        netCents: 1,
        gstCents: 0,
        totalCents: 1,
      },
    }),
  );
});
test("saved snapshot agrees and rates configurable", () => {
  const c = calculate({ ...base, gstRate: 10 });
  assert.equal(c.totalCents, 99000);
  assert.doesNotThrow(() =>
    calculate({ ...base, gstRate: 10, savedTotals: c }),
  );
});
test("dates reject invalid days", () => {
  assert.equal(displayDate("2026-11-11"), "11/11/2026");
  assert.throws(() => displayDate("2026-02-30"));
});
test("both templates render valid PDFs and sanitize filenames", async () => {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  for (const kind of ["invoice", "quotation"] as const) {
    const r = await generatePDF(
      kind,
      {
        ...base,
        number: "../TEST",
        siteAddress: "1/25 Example Street, Auckland",
      },
      referenceBusiness,
    );
    assert.equal(r.buffer.subarray(0, 4).toString(), "%PDF");
    assert.ok(!r.filename.includes("/"));
    assert.equal(
      r.filename,
      `TradeFlow_${kind === "invoice" ? "Invoice" : "Quotation"}_TEST_1_25_Example_Street_Auckland.pdf`,
    );
    const task = getDocument({
      data: new Uint8Array(r.buffer),
      useSystemFonts: true,
    });
    try {
      assert.equal((await task.promise).numPages, 1);
    } finally {
      await task.destroy();
    }
  }
});
test("reject overpayments and oversized line items before rendering", async () => {
  await assert.rejects(
    generatePDF(
      "invoice",
      { ...base, amountPaidCents: 999999 },
      referenceBusiness,
    ),
  );
  await assert.rejects(
    generatePDF(
      "invoice",
      {
        ...base,
        discount: undefined,
        items: [
          { description: "a".repeat(1201), quantity: "1", unitPriceCents: 100 },
        ],
      },
      referenceBusiness,
    ),
  );
});
test("measured long headers and maximum-height rows are handled safely", async () => {
  const data = {
    ...base,
    discount: undefined,
    customer: {
      name: "Customer with a long registered company name",
      billingAddress: "Unit 4, 100 Example Street\nExample Suburb\nAuckland",
      email: "customer@example.test",
      phone: "021 000 0000",
    },
    siteAddress:
      "A longer installation address that wraps across multiple lines in the project address field",
    projectTitle:
      "GLASS FABRICATION AND INSTALLATION WITH A LONG PROJECT HEADING",
  };
  const result = await generatePDF(
    "quotation",
    { ...data, validUntil: "2026-12-11" },
    referenceBusiness,
  );
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(result.buffer),
    useSystemFonts: true,
  });
  try {
    const page = await (await task.promise).getPage(1);
    const text = (await page.getTextContent()).items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    assert.match(text, /GLASS FABRICATION AND INSTALLATION/);
  } finally {
    await task.destroy();
  }
  await assert.rejects(
    generatePDF(
      "invoice",
      {
        ...base,
        discount: undefined,
        items: [
          {
            description: "Line\n".repeat(200),
            quantity: "1",
            unitPriceCents: 100,
          },
        ],
      },
      referenceBusiness,
    ),
    /too tall/,
  );
});

test("browser PDF entry point produces the original templates without a server request", async () => {
  const { generateBrowserPDF } = await import("../src/pdf/browser");
  for (const kind of ["invoice", "quotation"] as const) {
    const blob = await generateBrowserPDF(kind, base, referenceBusiness);
    assert.equal(blob.type, "application/pdf");
    assert.equal(
      Buffer.from(await blob.arrayBuffer())
        .subarray(0, 4)
        .toString(),
      "%PDF",
    );
  }
});

test("invoice and quotation PDFs include colours and multiple option groups in line descriptions", async () => {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  for (const kind of ["invoice", "quotation"] as const) {
    const data = {
      ...base,
      items: [
        {
          description: "Sliding Shower Glass",
          colour: "Gunmetal",
          quantity: "1",
          unitPriceCents: 120000,
        },
        {
          description: "Fence glass",
          quantity: "1",
          unitPriceCents: 107575,
          optionSelections: [
            {
              groupId: "frame",
              choiceId: "black",
              name: "Frame colour",
              value: "Black",
            },
            {
              groupId: "glass",
              choiceId: "clear",
              name: "Glass",
              value: "Clear",
            },
          ],
        },
      ],
      discount: undefined,
    };
    const { buffer } = await generatePDF(kind, data, referenceBusiness);
    const loadingTask = getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    try {
      const page = await pdf.getPage(1);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      assert.ok(text.includes("Sliding Shower Glass - Gunmetal"), text);
      assert.ok(
        text.includes("Fence glass - Frame colour: Black, Glass: Clear"),
        text,
      );
    } finally {
      await loadingTask.destroy();
    }
  }
});

test("discount summary combines item and document reductions without changing saved totals", async () => {
  const { discountSummary } = await import("../src/pdf/calculate");
  for (const pricingMode of ["exclusive", "inclusive", "exempt"] as const) {
    const totals = calculate({ ...base, pricingMode });
    const summary = discountSummary(totals);
    assert.equal(summary.grossSubtotalCents, 110000);
    assert.equal(summary.totalDiscountCents, 20000);
    assert.equal(
      summary.grossSubtotalCents - summary.totalDiscountCents,
      pricingMode === "inclusive" ? totals.totalCents : totals.netCents,
    );
    assert.equal(
      totals.subtotalCents,
      99000,
      "saved subtotal retains its original meaning",
    );
  }
  const zero = calculate({
    ...base,
    discount: undefined,
    items: [
      { description: "No discount", quantity: "1", unitPriceCents: 10000 },
    ],
  });
  assert.deepEqual(discountSummary(zero), {
    grossSubtotalCents: 10000,
    totalDiscountCents: 0,
  });
});

test("PDF discounts sit under the amount and total discount follows subtotal in both templates", async () => {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  for (const kind of ["invoice", "quotation"] as const) {
    const { buffer } = await generatePDF(kind, base, referenceBusiness);
    const task = getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });
    const pdf = await task.promise;
    try {
      const content = await (await pdf.getPage(1)).getTextContent();
      const items = content.items.filter((item) => "str" in item);
      const text = items.map((item) => item.str).join(" ");
      assert.ok(text.includes("Discount (10%): -$110.00"), text);
      assert.ok(text.includes("Net: $990.00"), text);
      const amountHeader = items.find((item) => item.str === "AMOUNT")!;
      const itemDiscount = items.find((item) =>
        item.str.startsWith("Discount (10%)"),
      )!;
      assert.ok(itemDiscount.transform[4] >= amountHeader.transform[4] - 1);
      assert.ok(itemDiscount.transform[5] < amountHeader.transform[5]);
      const subtotal = items.find((item) => item.str === "SUBTOTAL")!;
      const totalDiscount = items.find(
        (item) => item.str === "TOTAL DISCOUNT",
      )!;
      assert.ok(totalDiscount.transform[5] < subtotal.transform[5]);
      const reduction = items.find((item) => item.str === "-$200.00")!;
      assert.ok(reduction);
      assert.ok(
        Math.abs(reduction.transform[5] - totalDiscount.transform[5]) < 1,
      );
      assert.ok(text.includes("$1,100.00"));
      assert.ok(text.includes("$1,035.00"));
    } finally {
      await task.destroy();
    }
  }
});

test("multipage discount summaries keep the footer with document content", async () => {
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = {
    ...base,
    items: Array.from({ length: 42 }, (_, index) => ({
      ...base.items[0],
      description: `Item ${index + 1}: Shower glass`,
    })),
  };
  const { buffer } = await generatePDF("invoice", data, referenceBusiness);
  const task = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });
  const pdf = await task.promise;
  try {
    assert.ok(pdf.numPages > 1);
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const operators = await page.getOperatorList();
      assert.ok(!operators.fnArray.includes(OPS.paintImageXObject));
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
      assert.match(text, /TradeFlow/);
      assert.match(text, /DEMO - NOT FOR PAYMENT/);
      assert.ok(
        /Item \d+:|TOTAL DISCOUNT/.test(text),
        `Page ${number} must contain an item or the totals, rather than just a footer.`,
      );
    }
  } finally {
    await task.destroy();
  }
});
