import { referenceBusiness } from "@/pdf/business-settings";
import { calculate } from "@/pdf/calculate";
import { defaultCatalog } from "./catalog";
import {
  offsetDate,
  type Workspace,
  type BusinessDocument,
  type Kind,
  type Status,
} from "./model";
/** All customer and document records in this file are explicitly fictional demo data. */
export function createWorkspace(empty = false): Workspace {
  const customers = empty
    ? []
    : [
        {
          id: "customer-1",
          name: "Oliver Bennett",
          company: "Harbour Homes",
          email: "oliver@example.test",
          phone: "",
          billingAddress: "",
          siteAddress: "",
          notes: "",
        },
        {
          id: "customer-2",
          name: "Sophie Williams",
          company: "",
          email: "sophie@example.test",
          phone: "",
          billingAddress: "",
          siteAddress: "",
          notes: "",
        },
        {
          id: "customer-3",
          name: "James Taylor",
          company: "North Shore Projects",
          email: "james@example.test",
          phone: "",
          billingAddress: "",
          siteAddress: "",
          notes: "",
        },
        {
          id: "customer-4",
          name: "Emma Wilson",
          company: "",
          email: "emma@example.test",
          phone: "",
          billingAddress: "",
          siteAddress: "",
          notes: "",
        },
      ];
  const entries: [Kind, Status, number, number, number, string, number][] = [
    ["invoice", "sent", 0, 2, 1280, "Frameless Shower Glass", 14],
    ["quotation", "sent", 1, 1, 3600, "Glass Balustrade", 10],
    ["invoice", "sent", 2, 5, 4250, "Pool Glass Fence", -2],
    ["quotation", "accepted", 3, 3, 1920, "Walk-in Shower Glass", 10],
    ["invoice", "sent", 1, 8, 1480, "Sliding Shower Glass", 5],
    ["invoice", "draft", 0, 0, 2180, "Glass Balustrade", 14],
  ];
  const documents: BusinessDocument[] = empty
    ? []
    : entries.map(([kind, status, ci, days, price, description, due], i) => {
        const { name, company, email } = customers[ci];
        const data = {
          number: `${kind === "invoice" ? "INV" : "QUO"}-${String(1001 + i).padStart(4, "0")}`,
          date: offsetDate(-days),
          dueDate: kind === "invoice" ? offsetDate(due) : undefined,
          validUntil: kind === "quotation" ? offsetDate(due) : undefined,
          customer: { name, company, email },
          projectTitle: description.toUpperCase(),
          items: [
            {
              description,
              quantity: "1",
              unit: "job",
              unitPriceCents: price * 100,
            },
          ],
          pricingMode: "exclusive" as const,
          notes: "Fictional sample document for exploring JP Glass Manager.",
        };
        const totals = calculate(data);
        return {
          id: `demo-${i + 1}`,
          kind,
          status,
          data: { ...data, savedTotals: totals },
          business: { ...referenceBusiness },
          payments:
            i === 4
              ? [
                  {
                    id: "demo-payment",
                    date: offsetDate(-2),
                    amountCents: totals.totalCents,
                    reference: "Demo payment",
                  },
                ]
              : [],
          createdAt: new Date(offsetDate(-days) + "T00:00:00Z").toISOString(),
        };
      });
  return {
    version: 1,
    demo: !empty,
    documents,
    customers,
    catalog: empty ? [] : defaultCatalog(),
    business: { ...referenceBusiness },
    counters: { invoice: 1007, quotation: 1007 },
  };
}
