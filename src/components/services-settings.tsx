"use client";

import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  MonitorSmartphone,
  Package,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  catalogSettingsSchema,
  parseColourOptions,
  type CatalogSettingsValues,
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

export function ServicesSettings() {
  const { workspace, update, notify, storage, saving, canManageSettings } =
    useWorkspace();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "service" | "item">("all");
  const [editing, setEditing] = useState<CatalogEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<CatalogEntry | null>(null);
  const entries = workspace.catalog.filter(
    (entry) =>
      (filter === "all" || entry.type === filter) &&
      itemDescription(entry)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );

  async function save(values: CatalogValues) {
    const entry: CatalogEntry = {
      ...values,
      id: editing && editing !== "new" ? editing.id : crypto.randomUUID(),
    };
    if (!canManageSettings) {
      notify("Only administrators can change the catalogue.", true);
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
      notify("Service or item saved.");
    }
  }

  return (
    <div>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR WORK, READY TO QUOTE</p>
          <h1>Services & Items</h1>
          <p className="page-subtitle">
            Save the details you use on every quotation and invoice.
          </p>
        </div>
        <span className="settings-local-pill">
          <MonitorSmartphone size={14} />
          {storage === "supabase" ? "Supabase workspace" : "Local workspace"}
        </span>
      </div>
      <SettingsNavigation active="services" />
      <section className="panel catalog-panel">
        <div className="panel-heading">
          <div>
            <h2>
              Your catalogue{" "}
              <span className="count-badge">{workspace.catalog.length}</span>
            </h2>
            <p>
              Set default quantities, units and prices. Adjust them for each
              project.
            </p>
          </div>
          <Button
            disabled={!canManageSettings || saving}
            onClick={() => setEditing("new")}
          >
            <Plus size={16} />
            Add service or item
          </Button>
        </div>
        <div className="catalog-toolbar">
          <div className="search-field">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search services and items"
              placeholder="Search services & items…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="filter-chips" aria-label="Filter catalogue">
            {(["all", "service", "item"] as const).map((type) => (
              <button
                key={type}
                type="button"
                className={filter === type ? "active" : ""}
                aria-pressed={filter === type}
                onClick={() => setFilter(type)}
              >
                {type === "all"
                  ? "All"
                  : type === "service"
                    ? "Services"
                    : "Items"}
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
                {entry.colourOptions?.length ? (
                  <p>Colours: {entry.colourOptions.join(", ")}</p>
                ) : null}
                <p>
                  {entry.type === "service" ? "Service" : "Item"} · Default
                  quantity: {entry.quantity}
                  {entry.unit ? ` ${entry.unit}` : ""}
                </p>
              </div>
              <div className="catalog-price">
                <strong>
                  {entry.unitPrice === ""
                    ? "Price not set"
                    : currency(toCents(entry.unitPrice))}
                </strong>
                <small>
                  {entry.unitPrice === ""
                    ? "Enter when quoting"
                    : `NZD${entry.unit ? ` / ${entry.unit}` : " / unit"}`}
                </small>
              </div>
              <div className="catalog-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!canManageSettings || saving}
                  aria-label={`Edit ${itemDescription(entry)}`}
                  onClick={() => setEditing(entry)}
                >
                  <Pencil size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={!canManageSettings || saving}
                  aria-label={`Delete ${itemDescription(entry)}`}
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
                ? "No matching services or items"
                : "Build your catalogue"}
            </h3>
            <p>
              {workspace.catalog.length
                ? "Try another search or filter."
                : "Add your first service or item to speed up your next document."}
            </p>
            <Button
              disabled={!canManageSettings || saving}
              onClick={() => setEditing("new")}
            >
              <Plus size={16} />
              Add service or item
            </Button>
          </div>
        ) : null}
      </section>
      <p className="catalog-note">
        Prices use the GST setting on each document. Updating your catalogue
        keeps existing document lines unchanged.
      </p>
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        title={
          editing === "new" ? "Add service or item" : "Edit service or item"
        }
        description="Save a reusable starting point for quotations and invoices."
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
        title="Delete service or item?"
        description="Existing quotations and invoices will keep their original line items."
      >
        <p className="confirmation-description">
          Remove “{deleting ? itemDescription(deleting) : ""}” from your
          catalogue?
        </p>
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            Keep entry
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
                notify("Catalogue entry deleted.");
              }
            }}
          >
            Delete entry
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

function CatalogForm({
  entry,
  onSave,
  onCancel,
}: {
  entry?: CatalogEntry;
  onSave: (values: CatalogValues) => Promise<void>;
  onCancel: () => void;
}) {
  const {
    register,
    control,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CatalogSettingsValues>({
    resolver: zodResolver(catalogSettingsSchema),
    defaultValues: {
      ...entry,
      colourOptionsText: (entry?.colourOptions ?? []).join("\n"),
      colourPrices: entry?.colourPrices ?? [],
      ...(!entry
        ? {
            type: "service",
            description: "",
            colour: "",
            quantity: "1",
            unit: "",
            unitPrice: "",
          }
        : {}),
    },
  });
  const colourOptionsText = useWatch({ control, name: "colourOptionsText" });
  const defaultColour = useWatch({ control, name: "colour" });
  const colours = parseColourOptions(colourOptionsText || "");
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        const activeColours = parseColourOptions(
          getValues("colourOptionsText"),
        );
        setValue(
          "colourPrices",
          (getValues("colourPrices") ?? []).filter((price) =>
            activeColours.includes(price.colour),
          ),
        );
        return handleSubmit(({ colourOptionsText, ...values }) =>
          onSave({
            ...values,
            colourOptions: parseColourOptions(colourOptionsText),
            colourPrices: values.colourPrices?.filter((price) =>
              parseColourOptions(colourOptionsText).includes(price.colour),
            ),
          }),
        )(event);
      }}
      noValidate
    >
      <label className="field">
        Type
        <select {...register("type")}>
          <option value="service">Service</option>
          <option value="item">Item</option>
        </select>
      </label>
      <label className="field">
        Name or description
        <textarea
          rows={3}
          {...register("description")}
          placeholder="e.g. Frameless Shower Glass"
          aria-invalid={!!errors.description}
        />
        {errors.description ? (
          <small className="field-error">{errors.description.message}</small>
        ) : null}
      </label>
      <div className="form-grid">
        <label className="field field-full">
          Colour options
          <textarea
            rows={6}
            {...register("colourOptionsText")}
            placeholder={
              "Silver\nBlack\nGunmetal\nBrushed Nickel\nBronze\nGold"
            }
            aria-invalid={!!errors.colourOptionsText}
          />
          <small className="input-hint">
            Enter one colour per line, or separate colours with commas. These
            options belong only to this service or item.
          </small>
          {errors.colourOptionsText ? (
            <small className="field-error">
              {errors.colourOptionsText.message}
            </small>
          ) : null}
        </label>
        {colours.length ? (
          <div className="field-full form-stack">
            <div>
              <h3>Prices by colour</h3>
              <p className="input-hint">
                Set a unit price for each colour. Leave blank to use the default
                unit price below.
              </p>
            </div>
            <Controller
              name="colourPrices"
              control={control}
              render={({ field }) => (
                <div className="form-grid">
                  {Array.from(new Set(colours)).map((colour) => {
                    const index = (field.value ?? []).findIndex(
                      (price) => price.colour === colour,
                    );
                    const error =
                      index >= 0
                        ? errors.colourPrices?.[index]?.unitPrice
                        : undefined;
                    return (
                      <label className="field" key={colour}>
                        {colour} unit price (NZD)
                        <div className="money-input">
                          <span>$</span>
                          <input
                            inputMode="decimal"
                            placeholder="Use default price"
                            value={
                              index >= 0
                                ? (field.value?.[index].unitPrice ?? "")
                                : ""
                            }
                            aria-invalid={!!error}
                            onBlur={field.onBlur}
                            onChange={(event) => {
                              const prices = [...(field.value ?? [])];
                              if (index >= 0)
                                prices[index] = {
                                  colour,
                                  unitPrice: event.target.value,
                                };
                              else
                                prices.push({
                                  colour,
                                  unitPrice: event.target.value,
                                });
                              field.onChange(prices);
                            }}
                          />
                        </div>
                        {error ? (
                          <small className="field-error">{error.message}</small>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              )}
            />
          </div>
        ) : null}
        <label className="field field-full">
          Default colour <span className="optional-label">Optional</span>
          <select {...register("colour")} aria-invalid={!!errors.colour}>
            <option value="">Choose on each document</option>
            {defaultColour && !colours.includes(defaultColour) ? (
              <option value={defaultColour}>
                {defaultColour} (removed from options)
              </option>
            ) : null}
            {Array.from(new Set(colours)).map((colour) => (
              <option key={colour} value={colour}>
                {colour}
              </option>
            ))}
          </select>
          {errors.colour ? (
            <small className="field-error">{errors.colour.message}</small>
          ) : null}
          <small className="input-hint">
            Used when adding this entry to a quotation or invoice.
          </small>
        </label>
        <label className="field">
          Default quantity
          <input
            inputMode="decimal"
            {...register("quantity")}
            aria-invalid={!!errors.quantity}
          />
          {errors.quantity ? (
            <small className="field-error">{errors.quantity.message}</small>
          ) : null}
        </label>
        <label className="field">
          Unit
          <select {...register("unit")}>
            <option value="">No unit</option>
            <option value="m">Metres (m)</option>
            <option value="m²">Square metres (m²)</option>
            <option value="each">Each</option>
            <option value="job">Job</option>
            <option value="hr">Hours (hr)</option>
          </select>
        </label>
        <label className="field field-full">
          Default unit price (NZD)
          <div className="money-input">
            <span>$</span>
            <input
              inputMode="decimal"
              {...register("unitPrice")}
              placeholder="Optional"
              aria-invalid={!!errors.unitPrice}
            />
          </div>
          <small className="input-hint">
            Used when the selected colour has no price of its own. Leave blank
            to enter a price for each project.
          </small>
          {errors.unitPrice ? (
            <small className="field-error">{errors.unitPrice.message}</small>
          ) : null}
        </label>
      </div>
      <div className="sheet-actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          Save {entry ? "changes" : "entry"}
        </Button>
      </div>
    </form>
  );
}
