import { Suspense } from "react";
import { DocumentRoute } from "@/components/record-route";
export default function Page() {
  return (
    <Suspense fallback={<p>Opening document…</p>}>
      <DocumentRoute kind="quotation" edit={false} />
    </Suspense>
  );
}
