"use client";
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
import { catalogItem } from "@/lib/catalog";
import { useWorkspace } from "./workspace-provider";
import Link from "next/link";
import { Button } from "./ui/button";
export const blankItem: ItemValues = {
  description: "",
  quantity: "1",
  unit: "",
  unitPrice: "",
  discountType: "none",
  discountValue: "0",
};
export function ItemEditor({
  item,
  onSave,
  onCancel,
}: {
  item?: ItemValues;
  onSave: (item: ItemValues) => void;
  onCancel: () => void;
}) {
  const { workspace } = useWorkspace();
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<ItemValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: item || blankItem,
  });
  const values = useWatch({ control });
  let total = 0;
  try {
    const parsed = itemFormSchema.safeParse(values);
    if (parsed.success)
      total = calculate({
        number: "PREVIEW",
        date: today(),
        customer: { name: "Preview" },
        pricingMode: "exempt",
        items: [itemFromForm(parsed.data)],
      }).totalCents;
  } catch {}
  return (
    <form className="form-stack" onSubmit={handleSubmit(onSave)}>
      <label className="field">
        Service or description
        <textarea
          rows={3}
          {...register("description")}
          placeholder="What are you supplying or installing?"
          aria-invalid={!!errors.description}
        />
        {errors.description ? (
          <small className="field-error">{errors.description.message}</small>
        ) : null}
      </label>
      <div>
        <p className="field-label">SAVED SERVICES & ITEMS</p>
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
              {values.description === entry.description ? (
                <Check size={12} />
              ) : (
                <Plus size={12} />
              )}{" "}
              {entry.description}
            </button>
          ))}
        </div>
      </div>
      <p className="input-hint">
        Choose an entry to fill its defaults.{" "}
        <Link href="/settings/services">Manage services & items</Link>
      </p>
      <div className="form-grid">
        <label className="field">
          Quantity
          <input
            inputMode="decimal"
            {...register("quantity")}
            placeholder="1"
          />
          {errors.quantity ? (
            <small className="field-error">{errors.quantity.message}</small>
          ) : null}
        </label>
        <label className="field">
          Unit <span className="optional-label">Optional</span>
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
          Unit price (NZD)
          <div className="money-input">
            <span>$</span>
            <input
              inputMode="decimal"
              {...register("unitPrice")}
              placeholder="0.00"
            />
          </div>
          {errors.unitPrice ? (
            <small className="field-error">{errors.unitPrice.message}</small>
          ) : null}
        </label>
        <label className="field">
          Discount type
          <select {...register("discountType")}>
            <option value="none">No discount</option>
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed amount ($)</option>
          </select>
        </label>
        <label className="field">
          Discount {values.discountType === "percentage" ? "(%)" : "(NZD)"}
          <input
            inputMode="decimal"
            {...register("discountValue")}
            disabled={values.discountType === "none"}
            placeholder="0"
          />
          {errors.discountValue ? (
            <small className="field-error">
              {errors.discountValue.message}
            </small>
          ) : null}
        </label>
      </div>
      <div className="item-preview-total">
        <span>
          Line total <small>Before document discount & GST</small>
        </span>
        <strong>{currency(total)}</strong>
      </div>
      <div className="sheet-actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">
          {item ? "Save changes" : "Add item"} <Check size={16} />
        </Button>
      </div>
    </form>
  );
}
