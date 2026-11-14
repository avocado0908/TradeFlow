"use client";
import { useTranslation } from "./language";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DocumentDetail } from "./document-detail";
import { DocumentEditor } from "./document-editor";
import { CustomerDetail } from "./customers";
import type { Kind } from "@/lib/model";
export function DocumentRoute({
  kind,
  edit = false,
}: {
  kind: Kind;
  edit?: boolean;
}) {
  const { t } = useTranslation();
  const id = useSearchParams().get("id");
  if (!id)
    return (
      <div className="empty-state">
        <h1>{t("Select a document")}</h1>
        <Link href={`/${t(kind === "invoice" ? "Invoices" : "Quotations")}/`}>
          {t("Back to ")}
          {t(kind === "invoice" ? "Invoices" : "Quotations")}
        </Link>
      </div>
    );
  return edit ? (
    <DocumentEditor kind={kind} id={id} />
  ) : (
    <DocumentDetail kind={kind} id={id} />
  );
}
export function CustomerRoute() {
  const { t } = useTranslation();
  const id = useSearchParams().get("id");
  if (!id)
    return (
      <div className="empty-state">
        <h1>{t("Select a customer")}</h1>
        <Link href="/customers/">{t("Back to customers")}</Link>
      </div>
    );
  return <CustomerDetail id={id} />;
}
