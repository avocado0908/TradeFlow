"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { welcomeKey } from "@/lib/demo-storage";
import { useTranslation } from "./language";
import { Button } from "./ui/button";

export function DemoWelcome() {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    try {
      setVisible(localStorage.getItem(welcomeKey) !== "yes");
    } catch {
      setVisible(true);
    }
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(welcomeKey, "yes");
    } catch {}
  }

  if (!visible) return null;
  return (
    <section
      className="panel demo-welcome"
      aria-labelledby="demo-welcome-title"
    >
      <button
        className="icon-button"
        onClick={dismiss}
        aria-label={t("Dismiss welcome message")}
      >
        <X size={18} />
      </button>
      <h2 id="demo-welcome-title">{t("Welcome to TradeFlow")}</h2>
      <p>
        {t(
          "Explore quotations, invoicing, payment tracking and installation scheduling. Sample records and your changes are saved in this browser.",
        )}
      </p>
      <div className="demo-welcome-actions">
        <Button size="sm" onClick={dismiss}>
          {t("Explore Dashboard")}
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link href="/quotations/new">{t("Create a Quotation")}</Link>
        </Button>
        <Button asChild size="sm" variant="secondary">
          <Link href="/invoices">{t("View Sample Invoices")}</Link>
        </Button>
      </div>
    </section>
  );
}
