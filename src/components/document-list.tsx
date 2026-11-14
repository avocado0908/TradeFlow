"use client";
import { useTranslation } from "./language";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Plus,
  Search,
  SlidersHorizontal,
  FileText,
  ReceiptText,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { DocumentCard, DocumentTable } from "./document-card";
import { Button } from "./ui/button";
import {
  type Kind,
  documentStatus,
  documentTotal,
  documentBalance,
  routeFor,
  titleFor,
} from "@/lib/model";
import { currency } from "@/pdf/calculate";
export function DocumentList({ kind }: { kind: Kind }) {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("status");
    if (status) setFilter(status);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 180);
    return () => clearTimeout(id);
  }, [search]);
  const all = workspace.documents.filter((d) => d.kind === kind);
  const statuses =
    kind === "invoice"
      ? [
          "all",
          "draft",
          "sent",
          "paid",
          "overdue",
          "partially paid",
          "cancelled",
        ]
      : ["all", "draft", "sent", "accepted", "rejected", "expired"];
  const filtered = all
    .filter(
      (d) =>
        (filter === "all" || documentStatus(d) === filter) &&
        `${d.data.siteAddress || ""} ${d.data.number} ${d.data.customer.name} ${d.data.customer.company || ""}`
          .toLowerCase()
          .includes(debounced.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "amount"
        ? documentTotal(b) - documentTotal(a)
        : sort === "oldest"
          ? a.createdAt.localeCompare(b.createdAt)
          : b.createdAt.localeCompare(a.createdAt),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const shown = filtered.slice((page - 1) * 10, page * 10);
  const Icon = kind === "invoice" ? ReceiptText : FileText;
  return (
    <div>
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {kind === "invoice"
              ? t("FROM WORK DONE TO WELL PAID")
              : t("THE START OF SOMETHING GOOD")}
          </p>
          <h1>{kind === "invoice" ? t("Invoices") : t("Quotations")}</h1>
          <p className="page-subtitle">
            {kind === "invoice"
              ? t("Keep your work, payments and next steps in view.")
              : t("Clear proposals. Confident next steps.")}
          </p>
        </div>
        <Button asChild className="header-create">
          <Link href={`${routeFor(kind)}/new`}>
            <Plus size={18} />
            <span>
              {t("New ")}
              {t(kind)}
            </span>
          </Link>
        </Button>
      </div>
      <div className="list-summary">
        <div>
          <span>
            {kind === "invoice"
              ? t("Total outstanding")
              : t("Awaiting a response")}
          </span>
          <strong>
            {currency(
              all
                .filter((d) =>
                  kind === "invoice"
                    ? !["paid", "draft", "cancelled"].includes(
                        documentStatus(d),
                      )
                    : documentStatus(d) === "sent",
                )
                .reduce(
                  (s, d) =>
                    s +
                    (kind === "invoice"
                      ? documentBalance(d)
                      : documentTotal(d)),
                  0,
                ),
            )}
            <small>NZD</small>
          </strong>
        </div>
        <div>
          <span>
            {kind === "invoice"
              ? t("Draft invoices")
              : t("Accepted quotations")}
          </span>
          <strong>
            {
              all.filter(
                (d) => d.status === (kind === "invoice" ? "draft" : "accepted"),
              ).length
            }
            <small>{t("documents")}</small>
          </strong>
        </div>
      </div>
      <section className="panel list-panel">
        <div className="list-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              type="search"
              aria-label={t("Search {v0}s", { v0: t(kind) })}
              placeholder={t("Search site address, number or customer…")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="search-key">⌕</span>
          </div>
          <label className="sort-control">
            <SlidersHorizontal size={16} />
            <span className="sr-only">{t("Sort documents")}</span>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="newest">{t("Newest first")}</option>
              <option value="oldest">{t("Oldest first")}</option>
              <option value="amount">{t("Highest amount")}</option>
            </select>
          </label>
        </div>
        <div className="filter-chips" aria-label={t("Filter by status")}>
          {statuses.map((status) => (
            <button
              key={status}
              onClick={() => {
                setFilter(status);
                setPage(1);
              }}
              className={filter === status ? "active" : ""}
              aria-pressed={filter === status}
            >
              {status === "all"
                ? t("All documents")
                : t(status.charAt(0).toUpperCase() + status.slice(1))}
              <span>
                {status === "all"
                  ? all.length
                  : all.filter((d) => documentStatus(d) === status).length}
              </span>
            </button>
          ))}
        </div>
        {shown.length ? (
          <>
            <div className="mobile-document-list">
              {shown.map((doc) => (
                <DocumentCard key={doc.id} document={doc} />
              ))}
            </div>
            <div className="desktop-document-list">
              <DocumentTable documents={shown} />
            </div>
          </>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">
              <Icon size={28} />
            </span>
            <h3>
              {search || filter !== "all"
                ? t("No matching documents")
                : t("No {v0}s yet", { v0: t(kind) })}
            </h3>
            <p>
              {search || filter !== "all"
                ? t("Try another search or change the filters.")
                : t(
                    "Create your first {v0} and keep your next project moving.",
                    { v0: t(kind) },
                  )}
            </p>
            {search || filter !== "all" ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                {t("Clear filters")}
              </Button>
            ) : (
              <Button asChild>
                <Link href={`${routeFor(kind)}/new`}>
                  <Plus size={17} />
                  {t(" New ")}
                  {t(titleFor(kind).toLowerCase())}
                </Link>
              </Button>
            )}
          </div>
        )}
        <div className="pagination">
          <span>
            {filtered.length
              ? t("{v0}–{v1} of {v2}", {
                  v0: (page - 1) * 10 + 1,
                  v1: Math.min(page * 10, filtered.length),
                  v2: filtered.length,
                })
              : t("0 documents")}
          </span>
          <div>
            <button
              className="icon-button"
              aria-label={t("Previous page")}
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ArrowLeft size={17} />
            </button>
            <span>
              {page} / {pages}
            </span>
            <button
              className="icon-button"
              aria-label={t("Next page")}
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
