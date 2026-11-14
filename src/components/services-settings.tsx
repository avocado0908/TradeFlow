"use client";
import { useTranslation } from "./language";

import { useState } from "react";
import {
  MonitorSmartphone,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  catalogOptionGroups,
  type CatalogEntry,
  type CatalogValues,
} from "@/lib/catalog";
import { currency } from "@/pdf/calculate";
import { toCents } from "@/lib/validation";
import { itemDescription } from "@/lib/item-description";
import { useWorkspace } from "./workspace-provider";
import { SettingsNavigation } from "./settings-navigation";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
import { CatalogForm } from "./catalog-form";

export function ServicesSettings() {
  const { t } = useTranslation();
  const { workspace, update, notify, storage, saving, canManageSettings } =
    useWorkspace();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "service" | "item">("all");
  const [editing, setEditing] = useState<CatalogEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<CatalogEntry | null>(null);
  const entries = workspace.catalog.filter(
    (entry) =>
      (filter === "all" || entry.type === filter) &&
      `${itemDescription(entry)} ${catalogOptionGroups(entry)
        .map(
          (group) =>
            `${group.name} ${group.choices.map((choice) => choice.name).join(" ")}`,
        )
        .join(" ")}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );

  async function save(values: CatalogValues) {
    const entry: CatalogEntry = {
      ...values,
      id: editing && editing !== "new" ? editing.id : crypto.randomUUID(),
    };
    if (!canManageSettings) {
      notify(t("Only administrators can change the catalogue."), true);
      return;
    }
    if (
      await update((state) => ({
        ...state,
        catalog:
          editing === "new"
            ? [...state.catalog, entry]
            : state.catalog.map((current) =>
                current.id === entry.id ? entry : current,
              ),
      }))
    ) {
      setEditing(null);
      notify(t("Service or item saved."));
    }
  }

  return (
    <div>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("YOUR WORK, READY TO QUOTE")}</p>
          <h1>{t("Services & Items")}</h1>
          <p className="page-subtitle">
            {t("Save the details you use on every quotation and invoice.")}
          </p>
        </div>
        <span className="settings-local-pill">
          <MonitorSmartphone size={14} />
          {storage === "supabase"
            ? t("Supabase workspace")
            : t("Local workspace")}
        </span>
      </div>
      <SettingsNavigation active="services" />
      <section className="panel catalog-panel">
        <div className="panel-heading">
          <div>
            <h2>
              {t("Your catalogue")}{" "}
              <span className="count-badge">{workspace.catalog.length}</span>
            </h2>
            <p>
              {t(
                "Set default quantities, units and GST-exclusive prices. Adjust them for each project.",
              )}
            </p>
          </div>
          <Button
            disabled={!canManageSettings || saving}
            onClick={() => setEditing("new")}
          >
            <Plus size={16} />
            {t("Add service or item")}
          </Button>
        </div>
        <div className="catalog-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              type="search"
              aria-label={t("Search services and items")}
              placeholder={t("Search services & items…")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="filter-chips" aria-label={t("Filter catalogue")}>
            {(["all", "service", "item"] as const).map((type) => (
              <button
                key={type}
                type="button"
                className={filter === type ? "active" : ""}
                aria-pressed={filter === type}
                onClick={() => setFilter(type)}
              >
                {type === "all"
                  ? t("All")
                  : type === "service"
                    ? t("Services")
                    : t("Items")}
              </button>
            ))}
          </div>
        </div>
        <div className="catalog-list">
          {entries.map((entry) => (
            <article className="catalog-row" key={entry.id}>
              <span className="catalog-icon">
                <Package size={19} />
              </span>
              <div className="catalog-description">
                <h3>{itemDescription(entry)}</h3>
                {catalogOptionGroups(entry).map((group) => (
                  <p key={group.id}>
                    {group.name}:{" "}
                    {group.choices.map((choice) => choice.name).join(", ")}
                  </p>
                ))}
                <p>
                  {entry.type === "service" ? t("Service") : t("Item")}
                  {t(" · Default quantity: ")}
                  {entry.quantity}
                  {entry.unit ? ` ${entry.unit}` : ""}
                </p>
              </div>
              <div className="catalog-price">
                <strong>
                  {entry.unitPrice === ""
                    ? t("Price not set")
                    : currency(toCents(entry.unitPrice))}
                </strong>
                <small>
                  {entry.unitPrice === ""
                    ? t("Enter when quoting")
                    : `NZD${entry.unit ? ` / ${entry.unit}` : " / unit"}`}
                </small>
              </div>
              <div className="catalog-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!canManageSettings || saving}
                  aria-label={t("Edit {v0}", { v0: itemDescription(entry) })}
                  onClick={() => setEditing(entry)}
                >
                  <Pencil size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!canManageSettings || saving}
                  aria-label={t("Delete {v0}", { v0: itemDescription(entry) })}
                  onClick={() => setDeleting(entry)}
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            </article>
          ))}
        </div>
        {entries.length === 0 ? (
          <div className="empty-state">
            <Package size={30} />
            <h3>
              {workspace.catalog.length
                ? t("No matching services or items")
                : t("Build your catalogue")}
            </h3>
            <p>
              {workspace.catalog.length
                ? t("Try another search or filter.")
                : t(
                    "Add your first service or item to speed up your next document.",
                  )}
            </p>
            <Button
              disabled={!canManageSettings || saving}
              onClick={() => setEditing("new")}
            >
              <Plus size={16} />
              {t("Add service or item")}
            </Button>
          </div>
        ) : null}
      </section>
      <p className="catalog-note">
        {t(
          "All service, item and option prices exclude GST. New quotations and invoices default to GST exclusive. Updating your catalogue keeps existing document lines unchanged.",
        )}
      </p>
      <Sheet
        open={editing !== null}
        wide
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title={
          editing === "new"
            ? t("Add service or item")
            : t("Edit service or item")
        }
        description={t(
          "Save a reusable starting point for quotations and invoices.",
        )}
      >
        {editing !== null ? (
          <CatalogForm
            key={editing === "new" ? "new" : editing.id}
            entry={editing === "new" ? undefined : editing}
            onSave={save}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </Sheet>
      <Sheet
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("Delete service or item?")}
        description={t(
          "Existing quotations and invoices will keep their original line items.",
        )}
      >
        <p className="confirmation-description">
          {t("Remove “")}
          {deleting ? itemDescription(deleting) : ""}
          {t("” from your catalogue?")}
        </p>
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            {t("Keep entry")}
          </Button>
          <Button
            variant="destructive"
            disabled={saving}
            onClick={async () => {
              if (!deleting) return;
              if (
                await update((state) => ({
                  ...state,
                  catalog: state.catalog.filter(
                    (entry) => entry.id !== deleting.id,
                  ),
                }))
              ) {
                setDeleting(null);
                notify(t("Catalogue entry deleted."));
              }
            }}
          >
            {t("Delete entry")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
