"use client";
import { recordHref, customerHref } from "@/lib/paths";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  UsersRound,
  Plus,
  Search,
  ChevronRight,
  Mail,
  Phone,
  MapPin,
  ArrowLeft,
  Pencil,
  FileText,
  ReceiptText,
} from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { Sheet } from "./ui/sheet";
import { Button } from "./ui/button";
import { CustomerForm } from "./customer-form";
import { DocumentCard } from "./document-card";
import { initials, documentMatchesCustomer } from "@/lib/model";
export function Customers({ startOpen = false }: { startOpen?: boolean }) {
  const { workspace } = useWorkspace();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(startOpen);
  const customers = workspace.customers.filter((c) =>
    `${c.name} ${c.company} ${c.email}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div>
      <div className="page-heading">
        <div>
          <p className="eyebrow">GOOD WORK STARTS WITH GOOD PEOPLE</p>
          <h1>Customers</h1>
          <p className="page-subtitle">The people behind your projects.</p>
        </div>
        <Button className="header-create" onClick={() => setOpen(true)}>
          <Plus size={18} /> New customer
        </Button>
      </div>
      <div className="customers-search search-field">
        <Search size={19} />
        <input
          type="search"
          placeholder="Search by name, company or email…"
          aria-label="Search customers"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="section-heading">
        <h2>
          All customers{" "}
          <span className="count-badge">{workspace.customers.length}</span>
        </h2>
        <span className="section-caption">Always within reach</span>
      </div>
      <div className="customer-grid">
        {customers.map((c) => (
          <Link
            key={c.id}
            className="customer-card panel"
            href={customerHref(c.id)}
          >
            <div className="customer-card-top">
              <span
                className={`customer-avatar customer-avatar-lg tint-${c.name.length % 4}`}
              >
                {initials(
                  c.company ||
                    c.name ||
                    c.siteAddress ||
                    c.email ||
                    "Unnamed customer",
                )}
              </span>
              <ChevronRight size={18} />
            </div>
            <h3>
              {c.company ||
                c.name ||
                c.siteAddress ||
                c.email ||
                "Unnamed customer"}
            </h3>
            <p>{c.company ? c.name : "Individual customer"}</p>
            <div className="customer-card-contact">
              <Mail size={15} />
              <span>{c.email || "No email added"}</span>
            </div>
            <div className="customer-card-bottom">
              <span>
                {
                  workspace.documents.filter((d) =>
                    documentMatchesCustomer(d, c),
                  ).length
                }{" "}
                documents
              </span>
              <span>
                View customer <ChevronRight size={13} />
              </span>
            </div>
          </Link>
        ))}
      </div>
      {!customers.length ? (
        <div className="panel empty-state">
          <UsersRound size={30} />
          <h3>
            {search ? "No customers found" : "Make your first connection"}
          </h3>
          <p>
            {search
              ? "Try another name or email address."
              : "Add a customer to get your next document started."}
          </p>
          <Button onClick={() => setOpen(true)}>
            <Plus size={17} />
            Add customer
          </Button>
        </div>
      ) : null}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="New customer"
        description="Save their details for the next project."
      >
        <CustomerForm
          onCancel={() => setOpen(false)}
          onSaved={(c) => {
            setOpen(false);
            router.push(customerHref(c.id));
          }}
        />
      </Sheet>
    </div>
  );
}
export function CustomerDetail({ id }: { id: string }) {
  const { workspace } = useWorkspace();
  const [edit, setEdit] = useState(false);
  const c = workspace.customers.find((c) => c.id === id);
  if (!c)
    return (
      <div className="empty-state">
        <h1>Customer not found</h1>
        <Link href="/customers">Back to customers</Link>
      </div>
    );
  const documents = workspace.documents.filter((d) =>
    documentMatchesCustomer(d, c),
  );
  return (
    <div className="detail-page">
      <Link className="back-link" href="/customers">
        <ArrowLeft size={16} /> Customers
      </Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CUSTOMER DETAILS</p>
          <h1>
            {c.company ||
              c.name ||
              c.siteAddress ||
              c.email ||
              "Unnamed customer"}
          </h1>
          <p className="page-subtitle">
            {c.company ? c.name : "Your customer, at a glance."}
          </p>
        </div>
        <Button variant="secondary" onClick={() => setEdit(true)}>
          <Pencil size={16} /> Edit customer
        </Button>
      </div>
      <div className="detail-columns">
        <div className="panel customer-detail-card">
          <span
            className={`customer-avatar customer-avatar-lg tint-${c.name.length % 4}`}
          >
            {initials(
              c.company ||
                c.name ||
                c.siteAddress ||
                c.email ||
                "Unnamed customer",
            )}
          </span>
          <h2>Contact details</h2>
          {[
            { icon: Mail, label: "Email", value: c.email },
            { icon: Phone, label: "Phone", value: c.phone },
            { icon: MapPin, label: "Billing address", value: c.billingAddress },
            {
              icon: MapPin,
              label: "Installation address",
              value: c.siteAddress,
            },
          ].map(({ icon: Icon, label, value }) => (
            <div className="contact-detail" key={label}>
              <Icon size={17} />
              <div>
                <span>{label}</span>
                <p>{value || "Not added"}</p>
              </div>
            </div>
          ))}
          {c.notes ? (
            <div className="internal-note">
              <strong>Internal notes</strong>
              <p>{c.notes}</p>
            </div>
          ) : null}
        </div>
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Document history</h2>
              <p>Every proposal and every project.</p>
            </div>
            <span className="count-badge">{documents.length}</span>
          </div>
          {documents.length ? (
            documents.map((d) => <DocumentCard key={d.id} document={d} />)
          ) : (
            <div className="empty-state compact">
              <FileText size={26} />
              <p>No documents for this customer yet.</p>
            </div>
          )}
          <div className="customer-document-actions">
            <Button asChild>
              <Link href={`/quotations/new?customer=${id}`}>
                <FileText size={16} /> New quotation
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={`/invoices/new?customer=${id}`}>
                <ReceiptText size={16} /> New invoice
              </Link>
            </Button>
          </div>
        </section>
      </div>
      <Sheet
        open={edit}
        onOpenChange={setEdit}
        title="Edit customer"
        description="Issued documents keep their original details."
      >
        <CustomerForm
          customer={c}
          onCancel={() => setEdit(false)}
          onSaved={() => setEdit(false)}
        />
      </Sheet>
    </div>
  );
}
