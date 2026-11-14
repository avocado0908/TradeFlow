"use client";
import { useTranslation } from "./language";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Plus } from "lucide-react";
import {
  itemFormSchema,
  itemFromForm,
  type ItemValues,
} from "@/lib/validation";
import { calculate, currency } from "@/pdf/calculate";
import { today } from "@/lib/model";
import { catalogItem, catalogOptionGroups } from "@/lib/catalog";
import {
  choiceSelection,
  configuredPrice,
  type OptionSelection,
} from "@/lib/item-options";
import {
  expandAdditionalItems,
  restoreAddonSelections,
} from "@/lib/additional-items";
import { itemDescription } from "@/lib/item-description";
import { useWorkspace } from "./workspace-provider";
import Link from "next/link";
import { Button } from "./ui/button";
export const blankItem: ItemValues = {
  description: "",
  colour: "",
  optionSelections: [],
  quantity: "1",
  unit: "",
  unitPrice: "",
  discountType: "none",
  discountValue: "0",
};
export function ItemEditor({
  item,
  relatedItems = [],
  onSave,
  onCancel,
}: {
  item?: ItemValues;
  relatedItems?: ItemValues[];
  onSave: (item: ItemValues) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const initialService = item?.parentLineId
    ? undefined
    : item?.catalogId
      ? workspace.catalog.find((entry) => entry.id === item.catalogId)
      : workspace.catalog.find(
          (entry) => entry.description === item?.description,
        );
  const initialGroups = initialService
    ? catalogOptionGroups(initialService)
    : [];
  const legacySelections = initialGroups.flatMap((group) => {
    const choice =
      group.name.toLowerCase() === "colour"
        ? group.choices.find((choice) => choice.name === item?.colour)
        : undefined;
    return choice
      ? [
          {
            groupId: group.id,
            choiceId: choice.id,
            name: group.name,
            value: choice.name,
          },
        ]
      : [];
  });
  const {
    register,
    control,
    setValue,
    setError,
    clearErrors,
    handleSubmit,
    formState: { errors },
  } = useForm<ItemValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: item
      ? restoreAddonSelections(
          {
            ...item,
            optionSelections: item.optionSelections ?? legacySelections,
          },
          relatedItems,
        )
      : blankItem,
  });
  const values = useWatch({ control });
  const selectedService = item?.parentLineId
    ? undefined
    : values.catalogId
      ? workspace.catalog.find((entry) => entry.id === values.catalogId)
      : workspace.catalog.find(
          (entry) => entry.description === values.description,
        );
  const groups = selectedService ? catalogOptionGroups(selectedService) : [];
  const selections = (values.optionSelections ?? []) as OptionSelection[];
  function chooseOption(groupId: string, choiceId: string) {
    const group = groups.find((group) => group.id === groupId);
    if (!group || !selectedService) return;
    const choice = choiceSelection(group, choiceId);
    const next = selections.filter((option) => option.groupId !== groupId);
    if (choice) next.push(choice);
    next.sort((a, b) => {
      const ai = groups.findIndex((group) => group.id === a.groupId);
      const bi = groups.findIndex((group) => group.id === b.groupId);
      return (ai < 0 ? groups.length : ai) - (bi < 0 ? groups.length : bi);
    });
    setValue("optionSelections", next, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("colour", "", { shouldDirty: true });
    if (group.pricing !== "separate")
      setValue(
        "unitPrice",
        configuredPrice(selectedService.unitPrice, groups, next),
        { shouldDirty: true, shouldValidate: true },
      );
    clearErrors("optionSelections");
  }
  let total = 0;
  try {
    const parsed = itemFormSchema.safeParse(values);
    if (parsed.success)
      total = calculate({
        number: t("PREVIEW"),
        date: today(),
        customer: { name: t("Preview") },
        pricingMode: "exempt",
        items: expandAdditionalItems(
          parsed.data,
          parsed.data.lineId || "preview",
          relatedItems,
        ).map(itemFromForm),
      }).totalCents;
  } catch {}
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit((values) => {
        const missing = groups.filter(
          (group) =>
            group.required &&
            !(values.optionSelections ?? []).some(
              (option) => option.groupId === group.id,
            ),
        );
        if (missing.length) {
          setError("optionSelections", {
            type: "required",
            message: t("Choose {v0}.", {
              v0: missing.map((group) => group.name).join(", "),
            }),
          });
          return;
        }
        onSave(values);
      })}
    >
      <label className="field">
        {t("Service or description")}
        <textarea
          rows={3}
          {...register("description")}
          placeholder={t("What are you supplying or installing?")}
          aria-invalid={!!errors.description}
        />
        {errors.description ? (
          <small className="field-error">{t(errors.description.message)}</small>
        ) : null}
      </label>
      {!item?.parentLineId ? (
        <>
          <div>
            <p className="field-label">{t("SAVED SERVICES & ITEMS")}</p>
            <div className="service-suggestions">
              {workspace.catalog.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    const defaults = catalogItem(entry);
                    for (const key of Object.keys(
                      defaults,
                    ) as (keyof ItemValues)[]) {
                      setValue(key, defaults[key], {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }
                  }}
                >
                  {(
                    values.catalogId
                      ? values.catalogId === entry.id
                      : values.description === entry.description
                  ) ? (
                    <Check size={12} />
                  ) : (
                    <Plus size={12} />
                  )}{" "}
                  {itemDescription(entry)}
                </button>
              ))}
            </div>
          </div>
          <p className="input-hint">
            {t("Choose an entry to fill its defaults.")}{" "}
            <Link href="/settings/services">
              {t("Manage services & items")}
            </Link>
          </p>
        </>
      ) : (
        <p className="input-hint">
          {t(
            "This additional item has its own quantity and rate. Edit the main service to change its selected fitting.",
          )}
        </p>
      )}
      <div className="form-grid">
        {groups.map((group) => {
          const selectionIndex = selections.findIndex(
            (option) => option.groupId === group.id,
          );
          const selected = selections.find(
            (option) => option.groupId === group.id,
          );
          return (
            <div className="field-full additional-option" key={group.id}>
              <label className="field">
                {group.name}{" "}
                <span className="optional-label">
                  {group.required ? t("Required") : t("Optional")}
                </span>
                <select
                  value={selected?.choiceId ?? ""}
                  onChange={(event) =>
                    chooseOption(group.id, event.target.value)
                  }
                  aria-invalid={!!errors.optionSelections}
                >
                  <option value="">
                    {t("Choose ")}
                    {group.name.toLowerCase()}
                  </option>
                  {selected &&
                  !group.choices.some(
                    (choice) => choice.id === selected.choiceId,
                  ) ? (
                    <option value={selected.choiceId}>
                      {selected.value}
                      {t(" (previously selected)")}
                    </option>
                  ) : null}
                  {group.choices.map((choice) => (
                    <option key={choice.id} value={choice.id}>
                      {choice.name}
                      {choice.price !== ""
                        ? ` — ${group.pricing === "extra" ? "+" : ""}${currency(Number(choice.price) * 100)} / ${group.pricing === "separate" ? group.unit || "each" : "unit"}`
                        : ""}
                    </option>
                  ))}
                </select>
              </label>
              {selected?.pricing === "separate" ? (
                <div className="form-grid additional-item-fields">
                  <label className="field">
                    {group.name} — {t("Quantity")}
                    <input
                      inputMode="decimal"
                      value={selected.quantity || ""}
                      onChange={(event) =>
                        setValue(
                          `optionSelections.${selectionIndex}.quantity`,
                          event.target.value,
                          { shouldDirty: true, shouldValidate: true },
                        )
                      }
                      aria-invalid={
                        !!errors.optionSelections?.[selectionIndex]?.quantity
                      }
                    />
                    {errors.optionSelections?.[selectionIndex]?.quantity && (
                      <small className="field-error">
                        {t(
                          errors.optionSelections[selectionIndex]?.quantity
                            ?.message,
                        )}
                      </small>
                    )}
                  </label>
                  <label className="field">
                    {t("Unit")}
                    <input readOnly value={selected.unit || "each"} />
                  </label>
                  <label className="field field-full">
                    {t("Unit price (NZD)")}
                    <div className="money-input">
                      <span>$</span>
                      <input
                        inputMode="decimal"
                        value={selected.unitPrice ?? ""}
                        onChange={(event) =>
                          setValue(
                            `optionSelections.${selectionIndex}.unitPrice`,
                            event.target.value,
                            { shouldDirty: true, shouldValidate: true },
                          )
                        }
                        aria-invalid={
                          !!errors.optionSelections?.[selectionIndex]?.unitPrice
                        }
                      />
                    </div>
                    {errors.optionSelections?.[selectionIndex]?.unitPrice && (
                      <small className="field-error">
                        {t(
                          errors.optionSelections[selectionIndex]?.unitPrice
                            ?.message,
                        )}
                      </small>
                    )}
                  </label>
                  <p className="input-hint field-full">
                    {t(
                      "This quantity is independent of the main service. It will appear as a separate line on the document.",
                    )}
                  </p>
                </div>
              ) : null}
            </div>
          );
        })}
        {selections
          .filter(
            (option) => !groups.some((group) => group.id === option.groupId),
          )
          .map((option) => (
            <p className="input-hint field-full" key={option.groupId}>
              {t("Saved ")}
              {option.name}: {option.value}
            </p>
          ))}
        {errors.optionSelections ? (
          <p className="field-error field-full" role="alert">
            {t(
              errors.optionSelections.message ||
                t("Check the selected options."),
            )}
          </p>
        ) : null}
        {!item?.parentLineId && !groups.length && !selections.length ? (
          <label className="field field-full">
            {t("Colour ")}
            <span className="optional-label">{t("Optional")}</span>
            <input
              {...register("colour")}
              placeholder={t("e.g. Gunmetal")}
              aria-invalid={!!errors.colour}
            />
            {errors.colour ? (
              <small className="field-error">{t(errors.colour.message)}</small>
            ) : null}
          </label>
        ) : null}
        {groups.length ? (
          <p className="input-hint field-full">
            {t(
              "Selected options appear on your PDF. Changing a choice fills the configured unit price; you can adjust it below for this project.",
            )}
          </p>
        ) : null}
        <label className="field">
          {t("Quantity")}
          <input
            inputMode="decimal"
            {...register("quantity")}
            placeholder="1"
          />
          {errors.quantity ? (
            <small className="field-error">{t(errors.quantity.message)}</small>
          ) : null}
        </label>
        <label className="field">
          {t("Unit ")}
          <span className="optional-label">{t("Optional")}</span>
          <select {...register("unit")}>
            <option value="">{t("No unit")}</option>
            <option value="m">{t("Metres (m)")}</option>
            <option value="m²">{t("Square metres (m²)")}</option>
            <option value="each">{t("Each")}</option>
            <option value="job">{t("Job")}</option>
            <option value="hr">{t("Hours (hr)")}</option>
          </select>
        </label>
        <label className="field field-full">
          {t("Unit price (NZD)")}
          <div className="money-input">
            <span>$</span>
            <input
              inputMode="decimal"
              {...register("unitPrice")}
              placeholder="0.00"
            />
          </div>
          {errors.unitPrice ? (
            <small className="field-error">{t(errors.unitPrice.message)}</small>
          ) : null}
        </label>
        <label className="field">
          {t("Discount type")}
          <select {...register("discountType")}>
            <option value="none">{t("No discount")}</option>
            <option value="percentage">{t("Percentage (%)")}</option>
            <option value="fixed">{t("Fixed amount ($)")}</option>
          </select>
        </label>
        <label className="field">
          {t("Discount ")}
          {values.discountType === "percentage" ? "(%)" : "(NZD)"}
          <input
            inputMode="decimal"
            {...register("discountValue")}
            disabled={values.discountType === "none"}
            placeholder="0"
          />
          {errors.discountValue ? (
            <small className="field-error">
              {t(errors.discountValue.message)}
            </small>
          ) : null}
        </label>
      </div>
      <div className="item-preview-total">
        <span>
          {t(
            selections.some((option) => option.pricing === "separate")
              ? "Total including additional items"
              : "Line total ",
          )}
          <small>{t("Before document discount & GST")}</small>
        </span>
        <strong>{currency(total)}</strong>
      </div>
      <div className="sheet-actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t("Cancel")}
        </Button>
        <Button type="submit">
          {item ? t("Save changes") : t("Add item")} <Check size={16} />
        </Button>
      </div>
    </form>
  );
}
