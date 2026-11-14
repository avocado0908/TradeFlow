"use client";
import { useTranslation } from "./language";
import Link from "next/link";

export function SettingsNavigation({
  active,
}: {
  active: "business" | "services";
}) {
  const { t } = useTranslation();
  return (
    <nav className="settings-navigation" aria-label={t("Settings sections")}>
      <Link
        href="/settings"
        aria-current={active === "business" ? "page" : undefined}
      >
        {t("Business settings")}
      </Link>
      <Link
        href="/settings/services"
        aria-current={active === "services" ? "page" : undefined}
      >
        {t("Services & Items")}
      </Link>
    </nav>
  );
}
