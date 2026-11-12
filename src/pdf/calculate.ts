import { Decimal } from "decimal.js";
import type { Discount, DocumentData } from "./types";
const round = (n: Decimal) => n.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
function money(n: number) {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new Error("Money must be non-negative integer cents");
  return new Decimal(n);
}
function discount(base: Decimal, d?: Discount) {
  if (!d) return new Decimal(0);
  if (
    !["percentage", "fixed"].includes(d.type) ||
    !Number.isFinite(d.value) ||
    d.value < 0
  )
    throw new Error("Invalid discount");
  if (d.type === "percentage" && d.value > 100)
    throw new Error("Percentage discount exceeds 100");
  const value =
    d.type === "percentage"
      ? round(base.mul(d.value).div(100))
      : money(d.value);
  if (value.gt(base)) throw new Error("Discount exceeds amount");
  return value;
}
export function calculate(data: DocumentData) {
  if (!["exclusive", "inclusive", "exempt"].includes(data.pricingMode))
    throw new Error("Invalid pricing mode");
  const rate = data.gstRate ?? 15;
  if (!Number.isFinite(rate) || rate < 0 || rate > 100)
    throw new Error("Invalid GST rate");
  if (!data.items.length) throw new Error("At least one line item is required");
  const lines = data.items.map((item) => {
    const qty = new Decimal(item.quantity);
    if (!qty.isFinite() || qty.lte(0) || qty.decimalPlaces() > 6)
      throw new Error("Quantity must be positive with at most six decimals");
    const gross = round(qty.mul(money(item.unitPriceCents)));
    if (!Number.isSafeInteger(gross.toNumber()))
      throw new Error("Line amount exceeds safe monetary range");
    const reduction = discount(gross, item.discount);
    return {
      grossCents: gross.toNumber(),
      discountCents: reduction.toNumber(),
      totalCents: gross.minus(reduction).toNumber(),
    };
  });
  const subtotal = lines.reduce((n, l) => n.plus(l.totalCents), new Decimal(0));
  const reduction = discount(subtotal, data.discount);
  const taxable = subtotal.minus(reduction);
  const gst =
    data.pricingMode === "exempt"
      ? new Decimal(0)
      : round(
          data.pricingMode === "inclusive"
            ? taxable.mul(rate).div(new Decimal(100).plus(rate))
            : taxable.mul(rate).div(100),
        );
  const net = data.pricingMode === "inclusive" ? taxable.minus(gst) : taxable;
  const total = net.plus(gst);
  const totals = {
    subtotalCents: subtotal.toNumber(),
    documentDiscountCents: reduction.toNumber(),
    netCents: net.toNumber(),
    gstCents: gst.toNumber(),
    totalCents: total.toNumber(),
  };
  if (Object.values(totals).some((n) => !Number.isSafeInteger(n)))
    throw new Error("Document exceeds safe monetary range");
  if (
    data.savedTotals &&
    Object.entries(totals).some(
      ([key, value]) => data.savedTotals![key as keyof typeof totals] !== value,
    )
  )
    throw new Error("Saved totals do not match calculated totals");
  return { ...totals, lines, rate };
}
export function currency(cents: number) {
  return new Intl.NumberFormat("en-NZ", {
    style: "currency",
    currency: "NZD",
  }).format(cents / 100);
}

/** Presentation totals before all discounts; saved financial snapshots stay unchanged. */
export function discountSummary(totals: ReturnType<typeof calculate>) {
  const itemDiscount = totals.lines.reduce(
    (sum, line) => sum.plus(line.discountCents),
    new Decimal(0),
  );
  const grossSubtotal = new Decimal(totals.subtotalCents)
    .plus(itemDiscount)
    .toNumber();
  const totalDiscount = itemDiscount
    .plus(totals.documentDiscountCents)
    .toNumber();
  if (![grossSubtotal, totalDiscount].every(Number.isSafeInteger))
    throw new Error("Document exceeds safe monetary range");
  return {
    grossSubtotalCents: grossSubtotal,
    totalDiscountCents: totalDiscount,
  };
}
