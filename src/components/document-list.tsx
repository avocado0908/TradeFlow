"use client";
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
              ? "FROM WORK DONE TO WELL PAID"
              : "THE START OF SOMETHING GOOD"}
          </p>
          <h1>{kind === "invoice" ? "Invoices" : "Quotations"}</h1>
          <p className="page-subtitle">
            {kind === "invoice"
              ? "Keep your work, payments and next steps in view."
              : "Clear proposals. Confident next steps."}
          </p>
        </div>
        <Button asChild className="header-create">
          <Link href={`${routeFor(kind)}/new`}>
            <Plus size={18} />
            <span>New {kind}</span>
          </Link>
        </Button>
      </div>
      <div className="list-summary">
        <div>
          <span>
            {kind === "invoice" ? "Total outstanding" : "Awaiting a response"}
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
            {kind === "invoice" ? "Draft invoices" : "Accepted quotations"}
          </span>
          <strong>
            {
              all.filter(
                (d) => d.status === (kind === "invoice" ? "draft" : "accepted"),
              ).length
            }
            <small>documents</small>
          </strong>
        </div>
      </div>
      <section className="panel list-panel">
        <div className="list-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              type="search"
              aria-label={`Search ${kind}s`}
              placeholder="Search site address, number or customer…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="search-key">⌕</span>
          </div>
          <label className="sort-control">
            <SlidersHorizontal size={16} />
            <span className="sr-only">Sort documents</span>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="amount">Highest amount</option>
            </select>
          </label>
        </div>
        <div className="filter-chips" aria-label="Filter by status">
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
                ? "All documents"
                : status.charAt(0).toUpperCase() + status.slice(1)}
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
                ? "No matching documents"
                : `No ${kind}s yet`}
            </h3>
            <p>
              {search || filter !== "all"
                ? "Try another search or change the filters."
                : `Create your first ${kind} and keep your next project moving.`}
            </p>
            {search || filter !== "all" ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button asChild>
                <Link href={`${routeFor(kind)}/new`}>
                  <Plus size={17} /> New {titleFor(kind).toLowerCase()}
                </Link>
              </Button>
            )}
          </div>
        )}
        <div className="pagination">
          <span>
            {filtered.length
              ? `${(page - 1) * 10 + 1}–${Math.min(page * 10, filtered.length)} of ${filtered.length}`
              : "0 documents"}
          </span>
          <div>
            <button
              className="icon-button"
              aria-label="Previous page"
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
              aria-label="Next page"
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
