"use client";
import { useTranslation } from "./language";
import { recordHref, customerHref } from "@/lib/paths";
import Link from "next/link";
import {
  FileText,
  ReceiptText,
  ArrowUpRight,
  ChevronRight,
} from "lucide-react";
import {
  type BusinessDocument,
  documentStatus,
  documentTotal,
  routeFor,
  initials,
} from "@/lib/model";
import { currency } from "@/pdf/calculate";
export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return (
    <span className={`status-badge status-${status.replaceAll(" ", "-")}`}>
      <span />
      {t(status.charAt(0).toUpperCase() + status.slice(1))}
    </span>
  );
}
export function DocumentCard({
  document: doc,
}: {
  document: BusinessDocument;
}) {
  const { t, date } = useTranslation();
  const status = documentStatus(doc);
  const Icon = doc.kind === "invoice" ? ReceiptText : FileText;
  return (
    <Link href={recordHref(doc.kind, doc.id)} className="document-card">
      <div className={`document-type-icon ${doc.kind}`}>
        <Icon size={20} />
      </div>
      <div className="document-card-info">
        <strong>{doc.data.siteAddress || t("Site address not set")}</strong>
        <span>
          {doc.data.number}
          <i /> {date(doc.data.date)}
        </span>
        <span>{doc.data.customer.company || doc.data.customer.name}</span>
      </div>
      <div className="document-card-end">
        <strong>{currency(documentTotal(doc))}</strong>
        <StatusBadge status={status} />
      </div>
      <ChevronRight size={16} className="document-chevron" />
    </Link>
  );
}
export function DocumentTable({
  documents,
}: {
  documents: BusinessDocument[];
}) {
  const { t, date } = useTranslation();
  return (
    <div className="document-table-wrap">
      <table className="document-table">
        <thead>
          <tr>
            <th>{t("Site address / number")}</th>
            <th>{t("Date")}</th>
            <th>{t("Status")}</th>
            <th className="align-right">{t("Amount (NZD)")}</th>
            <th>
              <span className="sr-only">{t("Open document")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {documents.map((doc) => (
            <tr key={doc.id}>
              <td>
                <Link
                  href={recordHref(doc.kind, doc.id)}
                  className="table-customer"
                >
                  <span
                    className={`customer-avatar tint-${doc.data.customer.name.length % 4}`}
                  >
                    {initials(
                      doc.data.customer.company || doc.data.customer.name,
                    )}
                  </span>
                  <span>
                    <strong>
                      {doc.data.siteAddress || t("Site address not set")}
                    </strong>
                    <small>{doc.data.number}</small>
                    <small>
                      {doc.data.customer.company || doc.data.customer.name}
                    </small>
                  </span>
                </Link>
              </td>
              <td>{date(doc.data.date, true)}</td>
              <td>
                <StatusBadge status={documentStatus(doc)} />
              </td>
              <td className="align-right table-amount">
                {currency(documentTotal(doc))}
              </td>
              <td>
                <Link
                  href={recordHref(doc.kind, doc.id)}
                  className="icon-button"
                  aria-label={t("Open {v0}", { v0: doc.data.number })}
                >
                  <ArrowUpRight size={17} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
