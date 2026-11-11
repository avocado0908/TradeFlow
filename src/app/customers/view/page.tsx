import { Suspense } from "react";
import { CustomerRoute } from "@/components/record-route";
export default function Page() {
  return (
    <Suspense fallback={<p>Opening customer…</p>}>
      <CustomerRoute />
    </Suspense>
  );
}
