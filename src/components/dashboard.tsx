"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  FileText,
  ReceiptText,
  Wallet,
  CircleCheck,
  Clock3,
  CircleAlert,
  ChevronRight,
  Layers3,
  CalendarDays,
} from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { DocumentCard, DocumentTable } from "./document-card";
import { Button } from "./ui/button";
import { currency } from "@/pdf/calculate";
import {
  today,
  documentStatus,
  documentTotal,
  documentBalance,
  paidCents,
  activePayments,
  offsetDate,
  formatDate,
} from "@/lib/model";
export function Dashboard() {
  const { workspace, storage, syncError } = useWorkspace();
  const [tab, setTab] = useState<"all" | "invoice" | "quotation">("all");
  const docs = workspace.documents;
  const invoices = docs.filter((d) => d.kind === "invoice");
  const outstanding = invoices.filter(
    (d) => !["draft", "cancelled", "paid"].includes(documentStatus(d)),
  );
  const overdue = invoices.filter((d) => documentStatus(d) === "overdue");
  const quotations = docs.filter(
    (d) => d.kind === "quotation" && d.status === "sent",
  );
  const month = today().slice(0, 7);
  const paid = invoices.reduce(
    (s, d) =>
      s +
      activePayments(d)
        .filter((p) => p.date.startsWith(month))
        .reduce((n, p) => n + p.amountCents, 0),
    0,
  );
  const metrics = [
    {
      label: "Outstanding",
      value: currency(outstanding.reduce((s, d) => s + documentBalance(d), 0)),
      icon: Wallet,
      note: `${outstanding.length} invoices awaiting payment`,
      short: "Awaiting payment",
      className: "metric-navy",
    },
    {
      label: "Paid this month",
      value: currency(paid),
      icon: CircleCheck,
      note: "Payments received this month",
      short: "Payments received",
      className: "metric-green",
    },
    {
      label: "Pending quotations",
      value: String(quotations.length).padStart(2, "0"),
      icon: Clock3,
      note: `${currency(quotations.reduce((s, d) => s + documentTotal(d), 0))} in potential work`,
      short: "Waiting for a response",
      className: "metric-purple",
    },
    {
      label: "Overdue invoices",
      value: String(overdue.length).padStart(2, "0"),
      icon: CircleAlert,
      note: `${currency(overdue.reduce((s, d) => s + documentBalance(d), 0))} to follow up`,
      short: "Ready to follow up",
      className: "metric-orange",
    },
  ];
  const recent = docs
    .filter((d) => tab === "all" || d.kind === tab)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
  const chart = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(today() + "T12:00:00Z");
    date.setUTCMonth(date.getUTCMonth() - (5 - i));
    const m = date.toISOString().slice(0, 7);
    return {
      label: new Intl.DateTimeFormat("en-NZ", {
        month: "short",
        timeZone: "UTC",
      }).format(date),
      paid: invoices.reduce(
        (s, d) =>
          s +
          activePayments(d)
            .filter((p) => p.date.startsWith(m))
            .reduce((n, p) => n + p.amountCents, 0),
        0,
      ),
    };
  });
  const max = Math.max(...chart.map((c) => c.paid), 100);
  const outstandingTotal = outstanding.reduce(
    (s, d) => s + documentBalance(d),
    0,
  );
  const allTotal =
    outstandingTotal + invoices.reduce((s, d) => s + paidCents(d), 0);
  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE, AT A GLANCE</p>
          <h1>
            Good to see you, {workspace.business.contactName || "there"}
            <span className="greeting-dot">.</span>
          </h1>
          <p className="page-subtitle">
            A little clarity for your working day.
          </p>
        </div>
        <div className="heading-date">
          <CalendarDays size={16} />
          {new Intl.DateTimeFormat("en-NZ", {
            weekday: "short",
            day: "numeric",
            month: "long",
            timeZone: "Pacific/Auckland",
          }).format(new Date())}
        </div>
      </div>
      <section className="metrics-grid" aria-label="Business overview">
        {metrics.map(({ label, value, icon: Icon, note, short, className }) => (
          <div className={`metric-card ${className}`} key={label}>
            <div className="metric-top">
              <span>{label}</span>
              <span className="metric-icon">
                <Icon size={17} />
              </span>
            </div>
            <strong className="metric-value">{value}</strong>
            <p className="metric-note desktop-only">{note}</p>
            <p className="metric-note mobile-only">{short}</p>
          </div>
        ))}
      </section>
      <section className="quick-action-section">
        <div className="section-heading">
          <h2>Let’s get to work</h2>
          <span className="section-caption">Your next project starts here</span>
        </div>
        <div className="quick-actions">
          <Link
            className="quick-action quick-action-primary"
            href="/quotations/new"
          >
            <div className="quick-icon">
              <FileText size={23} strokeWidth={1.6} />
            </div>
            <div>
              <strong>Create quotation</strong>
              <span>From a conversation to a proposal.</span>
            </div>
            <span className="quick-arrow">
              <ArrowUpRight size={21} />
            </span>
          </Link>
          <Link
            className="quick-action quick-action-light"
            href="/invoices/new"
          >
            <div className="quick-icon">
              <ReceiptText size={23} strokeWidth={1.6} />
            </div>
            <div>
              <strong>Create invoice</strong>
              <span>Good work deserves a prompt payment.</span>
            </div>
            <span className="quick-arrow">
              <ArrowUpRight size={21} />
            </span>
          </Link>
        </div>
      </section>
      <div className="dashboard-columns">
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h2>Recent documents</h2>
              <p>The latest across your workspace.</p>
            </div>
            <Link href="/invoices" className="text-link">
              View all <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="tabs" role="tablist" aria-label="Document type">
            {[
              { id: "all", label: "All documents" },
              { id: "quotation", label: "Quotations" },
              { id: "invoice", label: "Invoices" },
            ].map((t) => (
              <button
                role="tab"
                aria-selected={tab === t.id}
                className={tab === t.id ? "active" : ""}
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {recent.length ? (
            <>
              <div className="mobile-document-list">
                {recent.map((d) => (
                  <DocumentCard key={d.id} document={d} />
                ))}
              </div>
              <div className="desktop-document-list">
                <DocumentTable documents={recent} />
              </div>
            </>
          ) : (
            <div className="empty-state compact">
              <Layers3 size={30} />
              <h3>A clear start</h3>
              <p>Your quotations and invoices will appear here.</p>
              <Button asChild size="sm">
                <Link href="/invoices/new">
                  <Plus size={16} /> Create your first invoice
                </Link>
              </Button>
            </div>
          )}
          <div className="panel-footnote">
            <span className="small-dot" />{" "}
            {syncError
              ? "Connection needs attention."
              : storage === "supabase"
                ? "Shared records from Supabase."
                : "Up to date. Ready when you are."}
          </div>
        </section>
        <aside className="dashboard-aside">
          <section className="panel cashflow-panel">
            <div className="panel-heading">
              <div>
                <h2>Payment overview</h2>
                <p>A little perspective on cash flow.</p>
              </div>
              <span className="subtle-icon">
                <Wallet size={18} />
              </span>
            </div>
            <div className="payment-total">
              <span>Collected this month</span>
              <strong>
                {currency(paid)}
                <small>NZD</small>
              </strong>
            </div>
            <div
              className="mini-chart"
              role="img"
              aria-label={`Monthly payments: ${chart.map((c) => `${c.label} ${currency(c.paid)}`).join(", ")}`}
            >
              {chart.map((c, i) => (
                <div className="chart-column" key={`${c.label}-${i}`}>
                  <div className="chart-track">
                    <div
                      style={{
                        height: `${c.paid ? Math.max(8, (c.paid / max) * 100) : 3}%`,
                      }}
                      className={i === 5 ? "current" : ""}
                    />
                  </div>
                  <span>{c.label}</span>
                </div>
              ))}
            </div>
            <div className="payment-progress">
              <div>
                <span>
                  <i className="legend-dot navy" />
                  Received
                </span>
                <strong>
                  {currency(invoices.reduce((s, d) => s + paidCents(d), 0))}
                </strong>
              </div>
              <div>
                <span>
                  <i className="legend-dot grey" />
                  Outstanding
                </span>
                <strong>{currency(outstandingTotal)}</strong>
              </div>
              <div className="progress-track">
                <span
                  style={{
                    width: `${allTotal ? ((allTotal - outstandingTotal) / allTotal) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </section>
          <section className="followup-card">
            <span className="followup-icon">
              <Clock3 size={20} />
            </span>
            <div>
              <h3>
                {overdue.length
                  ? "A gentle nudge goes a long way."
                  : "A little follow-up, a big difference."}
              </h3>
              <p>
                {overdue.length
                  ? `${overdue.length} ${overdue.length === 1 ? "invoice is" : "invoices are"} overdue. Check in and keep things moving.`
                  : "Keep an eye on your outstanding invoices and stay one step ahead."}
              </p>
              <Link href="/invoices?status=overdue">
                Review invoices <ArrowRight size={15} />
              </Link>
            </div>
          </section>
        </aside>
      </div>
      <div className="workspace-bottom-note">
        <span className="small-brand-mark">JP</span>
        <span>
          Built for the way you work.
          <small>
            {workspace.demo
              ? "You’re viewing fictional demo records."
              : storage === "supabase"
                ? "Your records are saved in Supabase."
                : "Your drafts stay on this device."}
          </small>
        </span>
        <span className="bottom-note-location">AUCKLAND, NZ</span>
      </div>
    </div>
  );
}
