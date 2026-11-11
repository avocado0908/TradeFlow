import Link from "next/link";

export function SettingsNavigation({
  active,
}: {
  active: "business" | "services";
}) {
  return (
    <nav className="settings-navigation" aria-label="Settings sections">
      <Link
        href="/settings"
        aria-current={active === "business" ? "page" : undefined}
      >
        Business settings
      </Link>
      <Link
        href="/settings/services"
        aria-current={active === "services" ? "page" : undefined}
      >
        Services & Items
      </Link>
    </nav>
  );
}
