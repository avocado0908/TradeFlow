"use client";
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
  const id = useSearchParams().get("id");
  if (!id)
    return (
      <div className="empty-state">
        <h1>Select a document</h1>
        <Link href={`/${kind}s/`}>Back to {kind}s</Link>
      </div>
    );
  return edit ? (
    <DocumentEditor kind={kind} id={id} />
  ) : (
    <DocumentDetail kind={kind} id={id} />
  );
}
export function CustomerRoute() {
  const id = useSearchParams().get("id");
  if (!id)
    return (
      <div className="empty-state">
        <h1>Select a customer</h1>
        <Link href="/customers/">Back to customers</Link>
      </div>
    );
  return <CustomerDetail id={id} />;
}
