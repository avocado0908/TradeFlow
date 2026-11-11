"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty-state">
      <h1>Something needs a second look.</h1>
      <p>Your saved drafts are still on this device. Please try again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
