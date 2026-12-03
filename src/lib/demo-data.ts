import { referenceBusiness } from "@/pdf/business-settings";
import { calculate } from "@/pdf/calculate";
import { expandAdditionalItems } from "./additional-items";
import { catalogItem, defaultCatalog, type CatalogEntry } from "./catalog";
import {
  today,
  type Workspace,
  type BusinessDocument,
  type Customer,
  type Status,
} from "./model";
import { itemFromForm, savedTotalsSchema } from "./validation";

export const demoDocumentNote =
  "Fictional sample document for exploring TradeFlow.";

const profiles = [
  ["Mila Bennett", "Kōwhai Example Homes", "Titirangi"],
  ["Theo Sullivan", "", "Birkenhead"],
  ["Poppy Harris", "Sample Coast Builders", "Takapuna"],
  ["Eli Morgan", "", "Devonport"],
  ["Ivy Brooks", "Harbour Example Projects", "Hobsonville"],
  ["Noah Patel", "", "Mt Eden"],
  ["Ada Chen", "", "Onehunga"],
  ["Felix King", "West Sample Renovations", "New Lynn"],
  ["Zoe Fraser", "", "Albany"],
  ["Leo Martin", "", "Ellerslie"],
];

const prices = [
  ["job", "1280"],
  ["job", "1480"],
  ["job", "1190"],
  ["m", "495"],
  ["m", "450"],
  ["m", "610"],
  ["m", "118"],
  ["hr", "95"],
  ["job", "850"],
] as const;

function demoCatalogue(): CatalogEntry[] {
  const services = defaultCatalog().map((entry, index) => ({
    ...entry,
    unit: prices[index][0],
    unitPrice: prices[index][1],
  }));
  services[0].colourPrices = [
    { colour: "Black", unitPrice: "1340" },
    { colour: "Brushed Nickel", unitPrice: "1395" },
  ];
  services[6].optionGroups = [
    {
      id: "brackets",
      name: "Mounting brackets",
      required: false,
      pricing: "separate",
      unit: "each",
      quantity: "3",
      defaultChoiceId: "stainless",
      choices: [
        { id: "stainless", name: "Stainless steel", price: "42" },
        { id: "black", name: "Matte black", price: "49" },
      ],
    },
  ];
  const fittings = [
    ["Soft-close shower hinge pair", "145"],
    ["Square shower pull handle", "69"],
    ["Marine-grade glass spigot", "115"],
    ["Self-closing pool gate latch", "135"],
    ["Shower door water seal", "28"],
    ["Stainless glass clamp", "42"],
  ];
  return [
    ...services,
    ...fittings.map(([description, unitPrice], index): CatalogEntry => ({
      id: `fitting-${index + 1}`,
      type: "item",
      description,
      quantity: "1",
      unit: "each",
      unitPrice,
    })),
  ];
}

interface Quote {
  status: Status;
  customer: number;
  service: number;
  daysAgo: number;
  validFor: number;
  quantity?: string;
}
const quotes: Quote[] = [
  {
    status: "sent",
    customer: 1,
    service: 3,
    daysAgo: 1,
    validFor: 21,
    quantity: "7.2",
  },
  { status: "accepted", customer: 3, service: 2, daysAgo: 3, validFor: 21 },
  { status: "draft", customer: 4, service: 0, daysAgo: 0, validFor: 14 },
  {
    status: "rejected",
    customer: 0,
    service: 5,
    daysAgo: 8,
    validFor: 21,
    quantity: "3.5",
  },
  {
    status: "accepted",
    customer: 2,
    service: 4,
    daysAgo: 14,
    validFor: 30,
    quantity: "9.5",
  },
  {
    status: "accepted",
    customer: 6,
    service: 6,
    daysAgo: 9,
    validFor: 21,
    quantity: "4.2",
  },
  { status: "sent", customer: 5, service: 0, daysAgo: 6, validFor: 21 },
  { status: "sent", customer: 9, service: 8, daysAgo: 2, validFor: 21 },
  {
    status: "cancelled",
    customer: 7,
    service: 7,
    daysAgo: 13,
    validFor: 21,
    quantity: "4",
  },
  {
    status: "sent",
    customer: 8,
    service: 4,
    daysAgo: 35,
    validFor: 21,
    quantity: "12",
  },
  {
    status: "draft",
    customer: 6,
    service: 9,
    daysAgo: 1,
    validFor: 21,
    quantity: "2",
  },
  { status: "rejected", customer: 7, service: 10, daysAgo: 18, validFor: 21 },
];

interface Invoice {
  status: Status;
  customer: number;
  service: number;
  issued: number;
  due: number;
  quantity?: string;
  quote?: number;
  receipts?: number[];
  booking?: [day: number, time: string];
  month?: number;
}
const invoices: Invoice[] = [
  {
    status: "sent",
    customer: 0,
    service: 0,
    issued: -2,
    due: 14,
    booking: [0, "09:30"],
  },
  {
    status: "sent",
    customer: 2,
    service: 4,
    issued: -5,
    due: -2,
    quote: 4,
    booking: [3, "11:00"],
  },
  {
    status: "sent",
    customer: 1,
    service: 1,
    issued: -8,
    due: 5,
    receipts: [100],
    booking: [5, ""],
  },
  {
    status: "draft",
    customer: 0,
    service: 3,
    issued: 0,
    due: 14,
    quantity: "4.4",
  },
  {
    status: "sent",
    customer: 4,
    service: 0,
    issued: -5,
    due: 9,
    receipts: [35],
    booking: [7, "13:30"],
  },
  {
    status: "draft",
    customer: 6,
    service: 6,
    issued: 0,
    due: 14,
    quote: 5,
    booking: [10, "10:00"],
  },
  {
    status: "sent",
    customer: 7,
    service: 5,
    issued: -13,
    due: -1,
    quantity: "3.2",
    receipts: [20],
    booking: [12, "08:00"],
  },
  {
    status: "sent",
    customer: 8,
    service: 3,
    issued: -4,
    due: 12,
    quantity: "6.5",
    booking: [14, ""],
  },
  {
    status: "sent",
    customer: 9,
    service: 8,
    issued: -4,
    due: 12,
    receipts: [40, 60],
    booking: [18, "14:00"],
  },
  {
    status: "cancelled",
    customer: 5,
    service: 7,
    issued: -12,
    due: 2,
    quantity: "6",
  },
  {
    status: "sent",
    customer: 4,
    service: 1,
    issued: 0,
    due: 14,
    receipts: [100],
    month: 1,
  },
  {
    status: "sent",
    customer: 3,
    service: 2,
    issued: 0,
    due: 14,
    receipts: [100],
    month: 2,
  },
  {
    status: "sent",
    customer: 5,
    service: 5,
    issued: 0,
    due: 14,
    quantity: "4.5",
    receipts: [100],
    month: 3,
  },
  {
    status: "sent",
    customer: 6,
    service: 6,
    issued: 0,
    due: 14,
    quantity: "5.8",
    receipts: [100],
    month: 4,
  },
  {
    status: "sent",
    customer: 1,
    service: 3,
    issued: 0,
    due: 14,
    quantity: "5.2",
    receipts: [100],
    month: 5,
  },
];

export function createWorkspace(empty = false, anchor = today()): Workspace {
  const workspace: Workspace = {
    version: 1,
    demo: !empty,
    customers: [],
    documents: [],
    catalog: [],
    business: { ...referenceBusiness },
    counters: { invoice: 1001, quotation: 1001 },
  };
  if (empty) return workspace;

  const dateAt = (day: number, month?: number) => {
    const date = new Date(`${anchor}T12:00:00Z`);
    if (month !== undefined) {
      date.setUTCDate(8);
      date.setUTCMonth(date.getUTCMonth() - month);
    }
    date.setUTCDate(date.getUTCDate() + day);
    return date.toISOString().slice(0, 10);
  };
  const customers = profiles.map(
    ([name, company, suburb], index): Customer => ({
      id: `customer-${index + 1}`,
      name,
      company,
      email: `${name.split(" ")[0].toLowerCase()}@example.test`,
      phone: "",
      billingAddress: `${index + 11} Fictional Billing Lane, ${suburb}, Auckland`,
      siteAddress: `${index + 1} Demo Glazing Lane, ${suburb}, Auckland`,
      notes: "Fictional portfolio customer.",
    }),
  );
  const catalog = demoCatalogue();
  function details(
    customer: Customer,
    service: number,
    lineId: string,
    quantity?: string,
  ) {
    const { name, company, email, billingAddress, siteAddress } = customer;
    const entry = catalog[service];
    const item = catalogItem(entry);
    return {
      customer: { name, company, email, billingAddress },
      siteAddress,
      projectTitle: entry.description,
      items: expandAdditionalItems(
        {
          ...item,
          quantity: quantity || item.quantity,
        },
        lineId,
      ).map(itemFromForm),
      pricingMode: "exclusive" as const,
      gstRate: 15,
      notes: demoDocumentNote,
    };
  }
  const quotations = quotes.map((quote, index): BusinessDocument => {
    const id = `quotation-${index + 1}`;
    const customer = customers[quote.customer];
    const data = {
      ...details(customer, quote.service, id, quote.quantity),
      number: `QUO-${1001 + index}`,
      date: dateAt(-quote.daysAgo),
      validUntil: dateAt(quote.validFor - quote.daysAgo),
      discount:
        index === 6 ? { type: "percentage" as const, value: 5 } : undefined,
    };
    return {
      id,
      kind: "quotation",
      status: quote.status,
      customerId: customer.id,
      data: {
        ...data,
        savedTotals: savedTotalsSchema.parse(calculate(data)),
      },
      business: { ...referenceBusiness },
      payments: [],
      createdAt: `${data.date}T00:00:00.000Z`,
    };
  });
  const invoiceDocs = invoices.map((invoice, index): BusinessDocument => {
    const id = `invoice-${index + 1}`;
    const customer = customers[invoice.customer];
    const quote =
      invoice.quote === undefined ? undefined : quotations[invoice.quote];
    const data = {
      ...details(customer, invoice.service, id, invoice.quantity),
      ...quote?.data,
      number: `INV-${1001 + index}`,
      date: dateAt(invoice.issued, invoice.month),
      dueDate: dateAt(invoice.due, invoice.month),
      validUntil: undefined,
      paymentInstructions: "Simulation only. Do not transfer funds.",
    };
    const totals = calculate(data);
    let paid = 0;
    const payments = (invoice.receipts ?? []).map((percent, receipt) => {
      const amountCents = Math.min(
        totals.totalCents - paid,
        Math.round((totals.totalCents * percent) / 100),
      );
      paid += amountCents;
      return {
        id: `${id}-receipt-${receipt + 1}`,
        date: invoice.month === undefined ? anchor : dateAt(3, invoice.month),
        amountCents,
        reference:
          receipt === 0 && percent < 100 ? "Demo deposit" : "Demo receipt",
      };
    });
    return {
      id,
      kind: "invoice",
      status: invoice.status,
      customerId: customer.id,
      sourceQuotationId: quote?.id,
      data: {
        ...data,
        savedTotals: savedTotalsSchema.parse(totals),
        amountPaidCents: paid,
      },
      business: { ...referenceBusiness },
      payments,
      installation: invoice.booking
        ? { date: dateAt(invoice.booking[0]), time: invoice.booking[1] }
        : undefined,
      createdAt: `${data.date}T00:00:00.000Z`,
    };
  });
  return {
    ...workspace,
    customers,
    catalog,
    documents: [
      invoiceDocs[0],
      quotations[0],
      invoiceDocs[1],
      quotations[1],
      invoiceDocs[2],
      ...invoiceDocs.slice(3),
      ...quotations.slice(2),
    ],
    counters: {
      invoice: 1001 + invoiceDocs.length,
      quotation: 1001 + quotations.length,
    },
  };
}
