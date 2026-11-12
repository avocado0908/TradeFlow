import React from "react";
import {
  Document,
  Page,
  View,
  Text,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";
import { calculate, currency, discountSummary } from "./calculate";
import { wrapText, lines } from "./measure";
import { itemDescription } from "../lib/item-description";
import { optionSelectionsSchema } from "../lib/item-options";
import type { InvoiceData, QuotationData, TemplateProps } from "./types";
const navy = "#183A59",
  blue = "#319ACB",
  pale = "#E7F1F8",
  border = "#D6E2EB";
const s = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 8.2,
    color: "#34495A",
    paddingTop: 314,
    paddingBottom: 48,
    paddingHorizontal: 42.52,
  },
  header: { position: "absolute", top: 38, left: 42.52, right: 42.52 },
  brand: {
    height: 91,
    borderBottomWidth: 4,
    borderBottomColor: blue,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  logo: { width: 93, height: 87, objectFit: "contain" },
  heading: {
    fontFamily: "Helvetica-Bold",
    fontSize: 17,
    color: navy,
    textAlign: "right",
    alignSelf: "flex-end",
  },
  small: { fontSize: 8, color: "#536575", textAlign: "right" },
  grid: {
    marginTop: 14,
    borderTopWidth: 0.5,
    borderLeftWidth: 0.5,
    borderColor: border,
  },
  infoRow: { flexDirection: "row", minHeight: 29 },
  cell: {
    borderRightWidth: 0.5,
    borderBottomWidth: 0.5,
    borderColor: border,
    padding: 7,
    justifyContent: "center",
  },
  label: {
    width: "15%",
    fontFamily: "Helvetica-Bold",
    fontSize: 7.5,
    color: "#536575",
  },
  value: { width: "35%", fontSize: 8.5, color: "#263746" },
  section: {
    marginTop: 17,
    marginLeft: 6,
    marginBottom: 6,
    color: navy,
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
  },
  tableHead: {
    flexDirection: "row",
    backgroundColor: navy,
    color: "#FFFFFF",
    height: 26,
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
  },
  row: {
    flexDirection: "row",
    minHeight: 26,
    borderLeftWidth: 0.5,
    borderColor: border,
  },
  tableCell: {
    paddingHorizontal: 7,
    paddingVertical: 9,
    borderBottomWidth: 0.5,
    borderRightWidth: 0.5,
    borderColor: border,
  },
  desc: { width: "47.22%" },
  qty: { width: "10%" },
  rate: { width: "19.44%" },
  amount: { width: "23.34%" },
  summary: { marginTop: 25 },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 7,
    minHeight: 25.5,
    fontSize: 8.5,
  },
  bold: { fontFamily: "Helvetica-Bold" },
  total: {
    backgroundColor: pale,
    borderTopWidth: 1.2,
    borderTopColor: navy,
    color: navy,
    fontFamily: "Helvetica-Bold",
    fontSize: 13,
    paddingVertical: 10,
  },
  note: { marginTop: 14, borderWidth: 0.5, borderColor: border },
  noteTitle: {
    backgroundColor: pale,
    padding: 7,
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    color: navy,
  },
  noteBody: { padding: 8, fontSize: 8.2, lineHeight: 1.5 },
  footer: {
    marginTop: 22,
    paddingTop: 6,
    paddingHorizontal: 6,
    borderTopWidth: 0.8,
    borderTopColor: blue,
    flexDirection: "row",
    justifyContent: "space-between",
    color: "#536575",
    fontSize: 8,
  },
});
export function displayDate(date: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date
  )
    throw new Error("Invalid ISO date");
  return date.split("-").reverse().join("/");
}
function Info({ label, value }: { label: string; value?: string }) {
  return (
    <>
      <View style={[s.cell, s.label]}>
        <Text>{label}</Text>
      </View>
      <View style={[s.cell, s.value]}>
        <Text>{value || ""}</Text>
      </View>
    </>
  );
}
function Sum({
  label,
  value,
  total = false,
}: {
  label: string;
  value: number;
  total?: boolean;
}) {
  return (
    <View style={total ? [s.sumRow, s.total] : s.sumRow}>
      <Text style={s.bold}>{label}</Text>
      <Text>{currency(value)}</Text>
    </View>
  );
}
export function prepareDocument({
  data,
  business: b,
  logo,
  kind,
}: TemplateProps<InvoiceData & QuotationData> & {
  kind: "INVOICE" | "QUOTATION";
}) {
  const c = calculate(data);
  const discounts = discountSummary(c);
  const invoice = kind === "INVOICE";
  const date = displayDate(data.date);
  if (!data.number.trim() || !data.customer.name.trim())
    throw new Error("Document number and customer name are required");
  for (const item of data.items) {
    optionSelectionsSchema.parse(item.optionSelections ?? []);
    if (
      !item.description.trim() ||
      item.description.length > 1200 ||
      (item.unit?.length ?? 0) > 12 ||
      (item.colour?.length ?? 0) > 80
    )
      throw new Error(
        "Line description must contain 1-1200 characters; unit maximum is 12; colour maximum is 80",
      );
  }
  const billTo = wrapText(
    [
      data.customer.company,
      data.customer.name,
      data.customer.billingAddress,
      data.customer.email,
      data.customer.phone,
    ]
      .filter(Boolean)
      .join("\n"),
    162,
  );
  const contact = wrapText(
    [b.contactName, b.phone, b.email].filter(Boolean).join("\n"),
    162,
  );
  const site = wrapText(data.siteAddress || "", 162);
  const bank = wrapText(
    [b.accountName || b.companyName, b.accountNumber]
      .filter(Boolean)
      .join("\n"),
    162,
  );
  const bankLabel = wrapText(b.bankName || "BANK", 60, 7.5, true);
  const rowHeights = [
    Math.max(37, 14.5 + Math.max(lines(contact), lines(site)) * 9.35),
    29,
    Math.max(
      45,
      14.5 + Math.max(lines(bank), lines(billTo), lines(bankLabel)) * 9.35,
    ),
  ];
  const title = wrapText(data.projectTitle || kind, 496, 10, true);
  const tableTop =
    143 + rowHeights.reduce((a, b) => a + b, 0) + 17 + lines(title) * 11 + 6;
  if (tableTop > 430)
    throw new Error(
      "Customer or business details exceed the header space; shorten these fields",
    );
  if (
    data.number.length > 40 ||
    b.footerName.length > 70 ||
    (b.footerMessage?.length ?? 0) > 140
  )
    throw new Error("Document number or footer exceeds its available space");
  const pageBodyHeight = 841.89 - 48 - tableTop - 26;
  const descriptions = data.items.map((item) =>
    wrapText(itemDescription(item), 225, 8.2),
  );
  descriptions.forEach((text, i) => {
    if (
      lines(text) * 10.66 + 19 + (c.lines[i].discountCents > 0 ? 12 : 0) >
      pageBodyHeight
    )
      throw new Error(
        "Line item is too tall for a page; divide it into shorter items",
      );
  });
  const paid = data.amountPaidCents ?? 0;
  if (!Number.isSafeInteger(paid) || paid < 0 || paid > c.totalCents)
    throw new Error("Amount paid must be between zero and the invoice total");
  const terms = data.terms ?? (invoice ? b.invoiceTerms : b.quotationTerms);
  const expiry = invoice ? data.dueDate : data.validUntil;
  if (expiry) displayDate(expiry);
  return {
    c,
    discounts,
    invoice,
    date,
    billTo,
    contact,
    site,
    bank,
    bankLabel,
    rowHeights,
    title,
    tableTop,
    descriptions,
    paid,
    terms,
    expiry,
  };
}
export function BusinessDocument({
  data,
  business: b,
  logo,
  kind,
}: TemplateProps<InvoiceData & QuotationData> & {
  kind: "INVOICE" | "QUOTATION";
}) {
  const {
    c,
    discounts,
    invoice,
    date,
    billTo,
    contact,
    site,
    bank,
    bankLabel,
    rowHeights,
    title,
    tableTop,
    descriptions,
    paid,
    terms,
    expiry,
  } = prepareDocument({ data, business: b, logo, kind });
  const summaryEndsDocument = !(
    expiry ||
    data.notes ||
    terms ||
    b.address ||
    (invoice && (data.paymentReference || data.paymentInstructions))
  );
  return (
    <Document
      title={`${kind} ${data.number}`}
      author={b.companyName}
      subject="NZD"
    >
      <Page size="A4" style={[s.page, { paddingTop: tableTop + 26 }]} wrap>
        <View fixed style={s.header}>
          <View style={s.brand}>
            <Image src={logo} style={s.logo} />
            <View>
              <Text style={s.heading}>{kind}</Text>
              <Text style={s.small}>
                {kind} NO. {data.number}
              </Text>
            </View>
          </View>
          <View style={s.grid}>
            <View style={[s.infoRow, { minHeight: rowHeights[0] }]}>
              <Info label="CONTACT" value={contact} />
              <Info label={"PROJECT\nADDRESS"} value={site} />
            </View>
            <View style={s.infoRow}>
              <Info label="GST NO." value={b.gstNumber} />
              <Info label="DATE" value={date} />
            </View>
            <View style={[s.infoRow, { minHeight: rowHeights[2] }]}>
              <Info label={bankLabel} value={bank} />
              <Info label="BILL TO" value={billTo} />
            </View>
          </View>
          <Text style={s.section}>{title}</Text>
        </View>
        <View
          fixed
          style={{
            position: "absolute",
            top: tableTop,
            left: 42.52,
            right: 42.52,
          }}
        >
          <View style={s.tableHead}>
            {["DESCRIPTION", "QTY", "UNIT RATE", "AMOUNT"].map((v, i) => (
              <Text
                key={v}
                style={[{ padding: 7 }, [s.desc, s.qty, s.rate, s.amount][i]]}
              >
                {v}
              </Text>
            ))}
          </View>
        </View>
        {data.items.map((item, i) => (
          <View
            wrap={false}
            key={i}
            style={[
              s.row,
              {
                backgroundColor: i % 2 ? pale : "#FFFFFF",
                minHeight: i === 0 ? 34 : 26,
              },
            ]}
          >
            <View style={[s.tableCell, s.desc]}>
              <Text style={{ fontSize: 8.2, lineHeight: 1.3 }}>
                {descriptions[i]}
              </Text>
            </View>
            <Text style={[s.tableCell, s.qty]}>
              {item.quantity}
              {item.unit ? ` / ${item.unit}` : ""}
            </Text>
            <Text style={[s.tableCell, s.rate]}>
              {currency(item.unitPriceCents)}
              {item.unit ? ` / ${item.unit}` : ""}
            </Text>
            <View style={[s.tableCell, s.amount]}>
              <Text>{currency(c.lines[i].grossCents)}</Text>
              {c.lines[i].discountCents > 0 ? (
                <>
                  <Text style={{ fontSize: 7, marginTop: 4, lineHeight: 1.2 }}>
                    Discount
                    {item.discount?.type === "percentage"
                      ? ` (${item.discount.value}%)`
                      : ""}
                    : {currency(-c.lines[i].discountCents)}
                  </Text>
                  <Text
                    style={{
                      fontSize: 7.5,
                      marginTop: 4,
                      fontFamily: "Helvetica-Bold",
                    }}
                  >
                    Net: {currency(c.lines[i].totalCents)}
                  </Text>
                </>
              ) : null}
            </View>
          </View>
        ))}
        {Array.from({ length: Math.max(0, 4 - data.items.length) }, (_, i) => (
          <View
            key={`blank-${i}`}
            style={[
              s.row,
              {
                backgroundColor: (data.items.length + i) % 2 ? pale : "#FFFFFF",
              },
            ]}
            wrap={false}
          >
            {[s.desc, s.qty, s.rate, s.amount].map((style, j) => (
              <Text
                key={j}
                style={[s.tableCell, style, { paddingVertical: 8 }]}
              >
                {j === 0 ? " " : ""}
              </Text>
            ))}
          </View>
        ))}
        <View
          style={s.summary}
          wrap={false}
          minPresenceAhead={summaryEndsDocument ? 70 : 0}
        >
          <Sum
            label={
              data.pricingMode === "inclusive"
                ? "SUBTOTAL INCLUDING GST"
                : "SUBTOTAL"
            }
            value={discounts.grossSubtotalCents}
          />
          <Sum
            label="TOTAL DISCOUNT"
            value={
              discounts.totalDiscountCents ? -discounts.totalDiscountCents : 0
            }
          />
          {discounts.totalDiscountCents > 0 &&
            data.pricingMode !== "inclusive" && (
              <Sum label="NET SUBTOTAL" value={c.netCents} />
            )}
          {data.pricingMode === "inclusive" && (
            <Sum label="SUBTOTAL EXCLUDING GST" value={c.netCents} />
          )}
          <Sum
            label={
              data.pricingMode === "exempt"
                ? "GST (NOT APPLICABLE)"
                : `GST (${c.rate}%)`
            }
            value={c.gstCents}
          />
          <Sum
            label={
              data.pricingMode === "exempt"
                ? "TOTAL NZD"
                : "TOTAL INCLUDING GST"
            }
            value={c.totalCents}
            total
          />
          {invoice && paid > 0 && (
            <>
              <Sum label="AMOUNT PAID" value={paid} />
              <Sum label="BALANCE DUE NZD" value={c.totalCents - paid} />
            </>
          )}
        </View>
        {(expiry ||
          (invoice && (data.paymentReference || data.paymentInstructions))) && (
          <View style={s.note} wrap={false}>
            <Text style={s.noteBody}>
              {[
                expiry
                  ? `${invoice ? "Due date" : "Valid until"}: ${displayDate(expiry)}`
                  : "",
                invoice && data.paymentReference
                  ? `Payment reference: ${data.paymentReference}`
                  : "",
                invoice ? data.paymentInstructions : "",
              ]
                .filter(Boolean)
                .join("\n")}
            </Text>
          </View>
        )}
        {data.notes && (
          <View style={s.note}>
            <Text style={s.noteTitle} minPresenceAhead={30}>
              {kind} NOTES
            </Text>
            <View style={{ padding: 8, minHeight: 36 }}>
              <Text style={{ fontSize: 8.2, lineHeight: 1.5 }}>
                {data.notes}
              </Text>
            </View>
          </View>
        )}
        {terms && (
          <View style={s.note}>
            <Text style={s.noteTitle} minPresenceAhead={30}>
              TERMS AND CONDITIONS
            </Text>
            <View style={{ padding: 8, minHeight: 36 }}>
              <Text style={{ fontSize: 8.2, lineHeight: 1.5 }}>{terms}</Text>
            </View>
          </View>
        )}
        {b.address && (
          <Text style={{ marginTop: 10 }}>
            {b.companyName}
            {"\n"}
            {b.address}
          </Text>
        )}
        <View style={s.footer} wrap={false}>
          <View>
            <Text style={s.bold}>{b.footerName}</Text>
            <Text>{b.footerMessage || ""}</Text>
          </View>
          <Text style={{ width: 240, textAlign: "right" }}>
            {kind} {data.number} · {date}
          </Text>
        </View>
        <Text
          fixed
          style={{
            position: "absolute",
            bottom: 24,
            right: 48,
            fontSize: 7,
            color: "#536575",
          }}
          render={({ pageNumber, totalPages }) =>
            totalPages > 1 ? `${pageNumber} / ${totalPages}` : ""
          }
        />
      </Page>
    </Document>
  );
}
