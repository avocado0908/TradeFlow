"use client";
import { useTranslation } from "./language";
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
  const { t, language } = useTranslation();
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
      label: t("Outstanding"),
      value: currency(outstanding.reduce((s, d) => s + documentBalance(d), 0)),
      icon: Wallet,
      note: t("{v0} invoices awaiting payment", { v0: outstanding.length }),
      short: t("Awaiting payment"),
      className: "metric-navy",
    },
    {
      label: t("Paid this month"),
      value: currency(paid),
      icon: CircleCheck,
      note: t("Payments received this month"),
      short: t("Payments received"),
      className: "metric-green",
    },
    {
      label: t("Pending quotations"),
      value: String(quotations.length).padStart(2, "0"),
      icon: Clock3,
      note: t("{v0} in potential work", {
        v0: currency(quotations.reduce((s, d) => s + documentTotal(d), 0)),
      }),
      short: t("Waiting for a response"),
      className: "metric-purple",
    },
    {
      label: t("Overdue invoices"),
      value: String(overdue.length).padStart(2, "0"),
      icon: CircleAlert,
      note: t("{v0} to follow up", {
        v0: currency(overdue.reduce((s, d) => s + documentBalance(d), 0)),
      }),
      short: t("Ready to follow up"),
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
      label: new Intl.DateTimeFormat(language === "en" ? "en-NZ" : "zh-CN", {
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
          <p className="eyebrow">{t("YOUR WORKSPACE, AT A GLANCE")}</p>
          <h1>
            {t("Good to see you, ")}
            {workspace.business.contactName || "there"}
            <span className="greeting-dot">.</span>
          </h1>
          <p className="page-subtitle">
            {t("A little clarity for your working day.")}
          </p>
        </div>
        <div className="heading-date">
          <CalendarDays size={16} />
          {new Intl.DateTimeFormat(language === "en" ? "en-NZ" : "zh-CN", {
            weekday: "short",
            day: "numeric",
            month: "long",
            timeZone: "Pacific/Auckland",
          }).format(new Date())}
        </div>
      </div>
      <section className="metrics-grid" aria-label={t("Business overview")}>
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
          <h2>{t("Let’s get to work")}</h2>
          <span className="section-caption">
            {t("Your next project starts here")}
          </span>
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
              <strong>{t("Create quotation")}</strong>
              <span>{t("From a conversation to a proposal.")}</span>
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
              <strong>{t("Create invoice")}</strong>
              <span>{t("Good work deserves a prompt payment.")}</span>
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
              <h2>{t("Recent documents")}</h2>
              <p>{t("The latest across your workspace.")}</p>
            </div>
            <Link href="/invoices" className="text-link">
              {t("View all ")}
              <ArrowUpRight size={15} />
            </Link>
          </div>
          <div className="tabs" role="tablist" aria-label={t("Document type")}>
            {[
              { id: "all", label: t("All documents") },
              { id: "quotation", label: t("Quotations") },
              { id: "invoice", label: t("Invoices") },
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
              <h3>{t("A clear start")}</h3>
              <p>{t("Your quotations and invoices will appear here.")}</p>
              <Button asChild size="sm">
                <Link href="/invoices/new">
                  <Plus size={16} />
                  {t(" Create your first invoice")}
                </Link>
              </Button>
            </div>
          )}
          <div className="panel-footnote">
            <span className="small-dot" />{" "}
            {syncError
              ? t("Connection needs attention.")
              : storage === "supabase"
                ? t("Shared records from Supabase.")
                : t("Up to date. Ready when you are.")}
          </div>
        </section>
        <aside className="dashboard-aside">
          <section className="panel cashflow-panel">
            <div className="panel-heading">
              <div>
                <h2>{t("Payment overview")}</h2>
                <p>{t("A little perspective on cash flow.")}</p>
              </div>
              <span className="subtle-icon">
                <Wallet size={18} />
              </span>
            </div>
            <div className="payment-total">
              <span>{t("Collected this month")}</span>
              <strong>
                {currency(paid)}
                <small>NZD</small>
              </strong>
            </div>
            <div
              className="mini-chart"
              role="img"
              aria-label={t("Monthly payments: {v0}", {
                v0: chart
                  .map((c) => `${c.label} ${currency(c.paid)}`)
                  .join(", "),
              })}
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
                  {t("Received")}
                </span>
                <strong>
                  {currency(invoices.reduce((s, d) => s + paidCents(d), 0))}
                </strong>
              </div>
              <div>
                <span>
                  <i className="legend-dot grey" />
                  {t("Outstanding")}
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
                  ? t("A gentle nudge goes a long way.")
                  : t("A little follow-up, a big difference.")}
              </h3>
              <p>
                {overdue.length
                  ? t("{v0} {v1} overdue. Check in and keep things moving.", {
                      v0: overdue.length,
                      v1: overdue.length === 1 ? "invoice is" : "invoices are",
                    })
                  : t(
                      "Keep an eye on your outstanding invoices and stay one step ahead.",
                    )}
              </p>
              <Link href="/invoices?status=overdue">
                {t("Review invoices ")}
                <ArrowRight size={15} />
              </Link>
            </div>
          </section>
        </aside>
      </div>
      <div className="workspace-bottom-note">
        <span className="small-brand-mark">JP</span>
        <span>
          {t("Built for the way you work.")}
          <small>
            {workspace.demo
              ? t("You’re viewing fictional demo records.")
              : storage === "supabase"
                ? t("Your records are saved in Supabase.")
                : t("Your drafts stay on this device.")}
          </small>
        </span>
        <span className="bottom-note-location">{t("AUCKLAND, NZ")}</span>
      </div>
    </div>
  );
}
