"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Clock3,
  Plus,
} from "lucide-react";
import { today, documentBalance } from "@/lib/model";
import {
  installationDate,
  installationPaymentStatus,
  scheduledInstallations,
} from "@/lib/installations";
import { recordHref } from "@/lib/paths";
import { currency } from "@/pdf/calculate";
import { useWorkspace } from "./workspace-provider";
import { useTranslation } from "./language";
import { Button } from "./ui/button";

export function InstallationCalendar() {
  const { workspace } = useWorkspace();
  const { t, language, date } = useTranslation();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("date");
    if (installationDate.safeParse(value).success) {
      setSelected(value!);
      setMonth(value!.slice(0, 7));
    }
  }, []);
  const locale = language === "en" ? "en-NZ" : "zh-CN";
  const countLabel = (count: number) =>
    t(count === 1 ? "{v0} installation" : "{v0} installations", { v0: count });
  const scheduled = scheduledInstallations(workspace.documents);
  const monthJobs = scheduled.filter((doc) =>
    doc.installation!.date.startsWith(month),
  );
  const dayJobs = scheduled.filter(
    (doc) => doc.installation!.date === selected,
  );
  const grouped = new Map<string, typeof scheduled>();
  scheduled.forEach((doc) =>
    grouped.set(doc.installation!.date, [
      ...(grouped.get(doc.installation!.date) || []),
      doc,
    ]),
  );
  const first = new Date(month + "-01T12:00:00Z");
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    return day.toISOString().slice(0, 10);
  });
  function moveMonth(offset: number) {
    const next = new Date(first);
    next.setUTCMonth(first.getUTCMonth() + offset);
    const value = next.toISOString().slice(0, 10);
    setMonth(value.slice(0, 7));
    setSelected(value);
  }
  return (
    <div className="installation-calendar">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("PLAN YOUR INSTALLATIONS")}</p>
          <h1>{t("Calendar")}</h1>
          <p className="page-subtitle">
            {t(
              "Installation dates, customers and payment status in one place.",
            )}
          </p>
        </div>
        <Button asChild>
          <Link href="/invoices/new">
            <Plus size={17} />
            {t("New invoice")}
          </Link>
        </Button>
      </div>
      <div className="calendar-summary">
        <div>
          <span>{t("Installations this month")}</span>
          <strong>{monthJobs.length}</strong>
        </div>
        <div>
          <span>{t("Paid")}</span>
          <strong>
            {
              monthJobs.filter(
                (doc) => installationPaymentStatus(doc) === "Paid",
              ).length
            }
          </strong>
        </div>
        <div>
          <span>{t("Awaiting payment")}</span>
          <strong>
            {
              monthJobs.filter(
                (doc) => installationPaymentStatus(doc) !== "Paid",
              ).length
            }
          </strong>
        </div>
      </div>
      <section className="panel calendar-panel">
        <div className="calendar-toolbar">
          <h2>
            {new Intl.DateTimeFormat(locale, {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            }).format(first)}
          </h2>
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const value = today();
                setSelected(value);
                setMonth(value.slice(0, 7));
              }}
            >
              {t("Today")}
            </Button>
            <button
              className="icon-button"
              onClick={() => moveMonth(-1)}
              aria-label={t("Previous month")}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              className="icon-button"
              onClick={() => moveMonth(1)}
              aria-label={t("Next month")}
            >
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
        <div className="calendar-weekdays" aria-hidden="true">
          {Array.from({ length: 7 }, (_, index) => (
            <span key={index}>
              {new Intl.DateTimeFormat(locale, {
                weekday: "short",
                timeZone: "UTC",
              }).format(new Date(Date.UTC(2026, 0, 5 + index)))}
            </span>
          ))}
        </div>
        <div className="calendar-grid" aria-label={t("Installation calendar")}>
          {cells.map((day) => {
            const jobs = grouped.get(day) || [];
            return (
              <button
                type="button"
                key={day}
                className={`calendar-day ${day.startsWith(month) ? "" : "outside-month"} ${day === today() ? "is-today" : ""}`}
                aria-pressed={selected === day}
                aria-label={`${date(day, true)} · ${countLabel(jobs.length)}`}
                onClick={() => {
                  setSelected(day);
                  if (!day.startsWith(month)) setMonth(day.slice(0, 7));
                }}
              >
                <span className="calendar-day-number">
                  {Number(day.slice(-2))}
                </span>
                {jobs.slice(0, 2).map((doc) => (
                  <span
                    key={doc.id}
                    className={`calendar-event-label calendar-payment-${installationPaymentStatus(doc) === "Paid" ? "paid" : "due"}`}
                  >
                    {doc.installation!.time || t("Time not set")}{" "}
                    <span>
                      {doc.data.siteAddress ||
                        doc.data.customer.company ||
                        doc.data.customer.name ||
                        doc.data.number}
                    </span>
                  </span>
                ))}
                {jobs.length > 0 && (
                  <span className="calendar-day-count">
                    {countLabel(jobs.length)}
                  </span>
                )}
                {jobs.length > 2 && (
                  <span className="calendar-more">+{jobs.length - 2}</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="calendar-help">
          {t(
            "New Zealand time (Pacific/Auckland). Select a day to see the projects below.",
          )}
        </p>
      </section>
      <section className="panel calendar-agenda">
        <div className="panel-heading">
          <div>
            <h2>{date(selected, true)}</h2>
            <p>{countLabel(dayJobs.length)}</p>
          </div>
          <CalendarDays size={21} />
        </div>
        {dayJobs.length ? (
          dayJobs.map((doc) => {
            const payment = installationPaymentStatus(doc);
            return (
              <Link
                href={recordHref("invoice", doc.id)}
                className="calendar-project"
                key={doc.id}
              >
                <div className="calendar-project-time">
                  <Clock3 size={16} />
                  <strong>{doc.installation!.time || t("Time not set")}</strong>
                </div>
                <div className="calendar-project-main">
                  <h3>{doc.data.siteAddress || t("Site address not set")}</h3>
                  <p>
                    {[doc.data.customer.company, doc.data.customer.name]
                      .filter(Boolean)
                      .join(" · ") || t("Unnamed customer")}
                  </p>
                  <small>
                    {doc.data.number} ·{" "}
                    {t(doc.status === "draft" ? "Draft" : "Invoice")}
                  </small>
                  {doc.data.customer.phone && <p>{doc.data.customer.phone}</p>}
                </div>
                <div className="calendar-project-payment">
                  <span
                    className={`status-badge status-${payment.toLowerCase().replaceAll(" ", "-")}`}
                  >
                    <span />
                    {t(payment)}
                  </span>
                  <strong>{currency(documentBalance(doc))}</strong>
                  <small>{t("Balance due")}</small>
                </div>
                <ChevronRight size={17} />
              </Link>
            );
          })
        ) : (
          <div className="empty-state compact">
            <MapPin size={27} />
            <h3>{t("No installations on this day")}</h3>
            <p>
              {t(
                "Add an installation date and optional time to an invoice to schedule a project.",
              )}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
