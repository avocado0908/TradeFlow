"use client";
import { useTranslation, LanguageSelector } from "./language";
import Link from "next/link";
import Image from "next/image";
import { assetPath } from "@/lib/paths";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  FileText,
  ReceiptText,
  UsersRound,
  Settings2,
  Plus,
  Ellipsis,
  ArrowUpRight,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  MonitorSmartphone,
  Cloud,
  RefreshCw,
  CalendarDays,
  Files,
} from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { useWorkspace } from "./workspace-provider";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./theme-toggle";
const nav = [
  {
    label: "Overview",
    mobile: "Home",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Quotations",
    mobile: "Quotations",
    href: "/quotations",
    icon: FileText,
  },
  {
    label: "Invoices",
    mobile: "Invoices",
    href: "/invoices",
    icon: ReceiptText,
  },
  {
    label: "Customers",
    mobile: "Customers",
    href: "/customers",
    icon: UsersRound,
  },
  {
    label: "Calendar",
    mobile: "Calendar",
    href: "/calendar",
    icon: CalendarDays,
  },
  { label: "Settings", mobile: "Settings", href: "/settings", icon: Settings2 },
];
export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const path = usePathname();
  const { workspace, ready, storage, saving, syncError, refresh } =
    useWorkspace();
  const [create, setCreate] = useState(false);
  const [more, setMore] = useState(false);
  const [documentsMenu, setDocumentsMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const active = (href: string) =>
    (href === "/dashboard" && path === "/") || path.startsWith(href);
  return (
    <div className={cn("app-shell", collapsed && "sidebar-collapsed")}>
      <a href="#main-content" className="skip-link">
        {t("Skip to content")}
      </a>
      <aside className="sidebar">
        <Link
          href="/dashboard"
          className="sidebar-brand"
          aria-label={t("JP Glass Manager home")}
        >
          <Image
            src={assetPath("/jpglass-logo.png")}
            alt="JP Glass"
            width={49}
            height={45}
            style={{ height: "auto" }}
            priority
          />
          <span>
            JP Glass<span className="brand-caption">{t("MANAGER")}</span>
          </span>
        </Link>
        <button
          className="sidebar-toggle icon-button"
          aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
        </button>
        <div className="workspace-switch">
          <span className="workspace-icon">JP</span>
          <div>
            <strong>{t("JP Glass workspace")}</strong>
            <span>{t("Auckland, New Zealand")}</span>
          </div>
          <span className="workspace-dot" />
        </div>
        <p className="nav-eyebrow">{t("WORKSPACE")}</p>
        <nav className="sidebar-nav" aria-label={t("Main navigation")}>
          {nav.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn("sidebar-link", active(href) && "active")}
              aria-current={active(href) ? "page" : undefined}
              title={collapsed ? label : undefined}
            >
              <Icon size={19} />
              <span>{t(label)}</span>
              {href === "/quotations" &&
              workspace.documents.filter(
                (d) => d.kind === "quotation" && d.status === "sent",
              ).length > 0 ? (
                <span className="nav-count">
                  {
                    workspace.documents.filter(
                      (d) => d.kind === "quotation" && d.status === "sent",
                    ).length
                  }
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="device-note">
            {storage === "supabase" ? (
              <Cloud size={19} />
            ) : (
              <MonitorSmartphone size={19} />
            )}
            <div>
              <strong>
                {storage === "supabase"
                  ? t("Your shared workspace")
                  : workspace.demo
                    ? t("A space to explore")
                    : t("Your device workspace")}
              </strong>
              <p>
                {storage === "supabase"
                  ? t("Records are saved in Supabase.")
                  : workspace.demo
                    ? t("Try the workflow with demo data.")
                    : t("Drafts are saved in this browser.")}
              </p>
              <Link href="/settings">
                {t("Workspace settings ")}
                <ArrowUpRight size={13} />
              </Link>
            </div>
          </div>
          <Link href="/settings" className="profile">
            <span className="avatar">
              {workspace.business.contactName?.slice(0, 1) || "JP"}
            </span>
            <span>
              <strong>{workspace.business.contactName || "JP Glass"}</strong>
              <small>
                {storage === "supabase"
                  ? t("Staff workspace")
                  : t("Local workspace")}
              </small>
            </span>
            <Settings2 size={17} />
          </Link>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <div className="desktop-breadcrumb">
            {t("Workspace ")}
            <ChevronRight size={14} />
            <strong>
              {t(nav.find((n) => active(n.href))?.label || "Overview")}
            </strong>
          </div>
          <Link href="/dashboard" className="mobile-brand">
            <Image
              src={assetPath("/jpglass-logo.png")}
              alt="JP Glass logo"
              width={34}
              height={32}
              style={{ height: "auto" }}
              priority
            />
            <span>
              JP Glass <small>{t("Manager")}</small>
            </span>
          </Link>
          <div className="topbar-right">
            <LanguageSelector />
            <ThemeToggle />
            {storage === "supabase" ? (
              <button
                className={`environment-badge cloud-refresh ${syncError ? "cloud-sync-error" : ""}`}
                onClick={() => {
                  void refresh();
                }}
                disabled={saving}
                aria-label={
                  saving
                    ? t("Saving to Supabase")
                    : t("Refresh Supabase records")
                }
                title={syncError || t("Refresh shared records")}
              >
                <Cloud size={13} />
                {saving
                  ? t("Saving…")
                  : syncError
                    ? t("Sync issue")
                    : "Supabase"}
                <RefreshCw size={11} />
              </button>
            ) : (
              <span className="environment-badge">
                <span />
                {workspace.demo ? t("Demo workspace") : t("On this device")}
              </span>
            )}
            <Link
              href="/settings"
              className="avatar avatar-sm"
              aria-label={t("Open profile and settings")}
            >
              {workspace.business.contactName?.slice(0, 1) || "JP"}
            </Link>
          </div>
        </header>
        <main id="main-content" className="main-content">
          {syncError && storage === "supabase" ? (
            <p role="alert" className="cloud-error-banner">
              {t("Cloud connection needs attention. ")}
              {t(syncError)}{" "}
              <button
                onClick={() => {
                  void refresh();
                }}
              >
                {t("Refresh records")}
              </button>
            </p>
          ) : null}
          {ready ? (
            children
          ) : (
            <div className="page-loading" role="status">
              <span className="loading-orbit" />
              {t("Opening your workspace…")}
            </div>
          )}
        </main>
        <footer className="desktop-footer">
          <span>JP Glass Manager</span>
          <span>
            <ShieldCheck size={13} />{" "}
            {storage === "supabase"
              ? t("Saved in Supabase PostgreSQL")
              : workspace.demo
                ? t("Demo data · Saved on this device")
                : t("Saved on this device")}
          </span>
        </footer>
      </div>
      <nav className="bottom-nav" aria-label={t("Mobile navigation")}>
        <Link
          href="/dashboard"
          className={cn("bottom-link", active("/dashboard") && "active")}
          aria-current={active("/dashboard") ? "page" : undefined}
        >
          <LayoutDashboard />
          <span>{t("Home")}</span>
        </Link>
        <button
          type="button"
          className={cn(
            "bottom-link",
            (active("/quotations") || active("/invoices")) && "active",
          )}
          onClick={() => setDocumentsMenu(true)}
          aria-haspopup="dialog"
          aria-expanded={documentsMenu}
        >
          <Files />
          <span>{t("Doc")}</span>
        </button>
        <button
          className="bottom-create"
          onClick={() => setCreate(true)}
          aria-label={t("Create new document or customer")}
        >
          <span>
            <Plus size={25} />
          </span>
          <small>{t("Create")}</small>
        </button>
        <Link
          href="/calendar"
          className={cn("bottom-link", active("/calendar") && "active")}
          aria-current={active("/calendar") ? "page" : undefined}
        >
          <CalendarDays />
          <span>{t("Calendar")}</span>
        </Link>
        <button
          className={cn(
            "bottom-link",
            (active("/customers") || active("/settings")) && "active",
          )}
          onClick={() => setMore(true)}
        >
          <Ellipsis />
          <span>{t("More")}</span>
        </button>
      </nav>
      <Sheet
        open={documentsMenu}
        onOpenChange={setDocumentsMenu}
        title={t("Documents")}
        description={t("Choose quotations or invoices.")}
      >
        <div className="create-options">
          <Link href="/quotations" onClick={() => setDocumentsMenu(false)}>
            <span className="option-icon">
              <FileText size={23} />
            </span>
            <strong>{t("Quotations")}</strong>
            <ChevronRight size={18} />
          </Link>
          <Link href="/invoices" onClick={() => setDocumentsMenu(false)}>
            <span className="option-icon">
              <ReceiptText size={23} />
            </span>
            <strong>{t("Invoices")}</strong>
            <ChevronRight size={18} />
          </Link>
        </div>
      </Sheet>
      <Sheet
        open={create}
        onOpenChange={setCreate}
        title={t("What would you like to create?")}
        description={t("A few details. A professional document.")}
      >
        <div className="create-options">
          {[
            {
              href: "/quotations/new",
              title: t("New quotation"),
              description: "Turn your next project into a proposal.",
              icon: FileText,
            },
            {
              href: "/invoices/new",
              title: t("New invoice"),
              description: t("Get your work ready for payment."),
              icon: ReceiptText,
            },
            {
              href: "/customers/new",
              title: t("New customer"),
              description: t("Keep their details close at hand."),
              icon: UsersRound,
            },
          ].map(({ href, title, description, icon: Icon }) => (
            <Link key={href} href={href} onClick={() => setCreate(false)}>
              <span className="option-icon">
                <Icon size={23} />
              </span>
              <span>
                <strong>{t(title)}</strong>
                <small>{description}</small>
              </span>
              <ChevronRight size={18} />
            </Link>
          ))}
        </div>
      </Sheet>
      <Sheet
        open={more}
        onOpenChange={setMore}
        title={t("Your workspace")}
        description={t("Everything else, in one place.")}
      >
        <div className="create-options">
          {nav
            .filter(({ href }) => ["/customers", "/settings"].includes(href))
            .map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setMore(false)}>
                <span className="option-icon">
                  <Icon />
                </span>
                <strong>{t(label)}</strong>
                <ChevronRight size={18} />
              </Link>
            ))}
        </div>
        <p className="helper-text">
          <Sparkles size={15} />{" "}
          {workspace.demo
            ? t("You’re exploring a demo workspace.")
            : t("Your workspace is stored on this device.")}
        </p>
      </Sheet>
    </div>
  );
}
