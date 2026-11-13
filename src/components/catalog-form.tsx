"use client";

import {
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  catalogFormSchema,
  catalogOptionGroups,
  showerColours,
  type CatalogEntry,
  type CatalogValues,
} from "@/lib/catalog";
import { optionGroupsSchema, type OptionGroup } from "@/lib/item-options";
import { Button } from "./ui/button";

export const serviceFormSchema = catalogFormSchema
  .omit({ colour: true, colourOptions: true, colourPrices: true })
  .extend({ optionGroups: optionGroupsSchema });
type FormValues = z.infer<typeof serviceFormSchema>;
function newGroup(name = "", colour = false): OptionGroup {
  return {
    id: crypto.randomUUID(),
    name,
    required: true,
    pricing: "extra",
    defaultChoiceId: "",
    choices: (colour ? showerColours : [""]).map((name) => ({
      id: crypto.randomUUID(),
      name,
      price: "",
    })),
  };
}

export function CatalogForm({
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
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: {
      type: entry?.type ?? "service",
      description: entry?.description ?? "",
      quantity: entry?.quantity ?? "1",
      unit: entry?.unit ?? "",
      unitPrice: entry?.unitPrice ?? "",
      optionGroups: entry ? structuredClone(catalogOptionGroups(entry)) : [],
    },
  });
  const groups = useFieldArray({
    control,
    name: "optionGroups",
    keyName: "fieldKey",
  });
  function starter(type: "shower" | "fence" | "handrail") {
    const definitions =
      type === "shower"
        ? [newGroup("Colour", true)]
        : type === "fence"
          ? [newGroup("Frame colour", true), newGroup("Glass")]
          : [newGroup("Colour", true), newGroup("Fitting")];
    definitions[0].pricing = "base";
    groups.replace(definitions);
    if (!getValues("description"))
      setValue(
        "description",
        type === "shower"
          ? "Shower box"
          : type === "fence"
            ? "Fence glass"
            : "Handrail",
        { shouldDirty: true },
      );
  }
  return (
    <form className="form-stack" onSubmit={handleSubmit(onSave)} noValidate>
      <div className="form-grid">
        <label className="field">
          Type
          <select {...register("type")}>
            <option value="service">Service</option>
            <option value="item">Item / material</option>
          </select>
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
        <label className="field field-full">
          Name or description
          <textarea
            rows={2}
            {...register("description")}
            placeholder="e.g. Shower box, Fence glass or Handrail"
            aria-invalid={!!errors.description}
          />
          {errors.description ? (
            <small className="field-error">{errors.description.message}</small>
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
        <label className="field">
          Base unit price (NZD, incl. GST)
          <div className="money-input">
            <span>$</span>
            <input
              inputMode="decimal"
              {...register("unitPrice")}
              placeholder="Enter when quoting"
              aria-invalid={!!errors.unitPrice}
            />
          </div>
          {errors.unitPrice ? (
            <small className="field-error">{errors.unitPrice.message}</small>
          ) : null}
        </label>
      </div>
      <section className="option-builder">
        <h3>Options for this service or item</h3>
        <p className="input-hint">
          Add groups such as Colour, Frame colour, Glass, Fitting, Size or
          Finish. Each group becomes a choice on quotations and invoices.
        </p>
        {!groups.fields.length ? (
          <div className="option-starters">
            <p className="field-label">START WITH A TEMPLATE</p>
            <div className="service-suggestions">
              <button type="button" onClick={() => starter("shower")}>
                Shower box · Colour
              </button>
              <button type="button" onClick={() => starter("fence")}>
                Fence glass · Frame colour + Glass
              </button>
              <button type="button" onClick={() => starter("handrail")}>
                Handrail · Colour + Fitting
              </button>
            </div>
            <p className="input-hint">
              Or add your own group below. Leave this section empty for a simple
              item without options.
            </p>
          </div>
        ) : null}
        {groups.fields.map((group, index) => (
          <OptionGroupEditor
            key={group.fieldKey}
            index={index}
            control={control}
            register={register}
            errors={errors}
            onRemove={() => groups.remove(index)}
            onUp={index > 0 ? () => groups.move(index, index - 1) : undefined}
            onDown={
              index < groups.fields.length - 1
                ? () => groups.move(index, index + 1)
                : undefined
            }
          />
        ))}
        {errors.optionGroups?.message || errors.optionGroups?.root?.message ? (
          <p role="alert" className="field-error">
            {errors.optionGroups.message || errors.optionGroups.root?.message}
          </p>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          disabled={groups.fields.length >= 12}
          onClick={() => groups.append(newGroup())}
        >
          <Plus size={15} />
          Add option group
        </Button>
        <p className="input-hint">
          All prices include GST and are per unit. One group may set the base
          unit price; other groups can add extra charges. Blank prices use the base price or add
          no extra charge. Prices can still be adjusted for each project.
        </p>
      </section>
      <div className="sheet-actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Save entry"}
        </Button>
      </div>
    </form>
  );
}

function OptionGroupEditor({
  index,
  control,
  register,
  errors,
  onRemove,
  onUp,
  onDown,
}: {
  index: number;
  control: Control<FormValues>;
  register: UseFormRegister<FormValues>;
  errors: FieldErrors<FormValues>;
  onRemove: () => void;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const path = `optionGroups.${index}` as const;
  const group = useWatch({ control, name: path });
  const choices = useFieldArray({
    control,
    name: `${path}.choices`,
    keyName: "fieldKey",
  });
  const error = errors.optionGroups?.[index];
  return (
    <fieldset className="option-group-card">
      <legend>Option group {index + 1}</legend>
      <div className="option-group-actions">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={!onUp}
          onClick={onUp}
          aria-label={`Move group ${index + 1} up`}
        >
          <ArrowUp size={14} />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={!onDown}
          onClick={onDown}
          aria-label={`Move group ${index + 1} down`}
        >
          <ArrowDown size={14} />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          onClick={onRemove}
          aria-label={`Remove group ${index + 1}`}
        >
          <Trash2 size={14} />
        </Button>
      </div>
      <div className="form-grid">
        <label className="field">
          Group name
          <input
            {...register(`${path}.name`)}
            placeholder="e.g. Frame colour"
            aria-invalid={!!error?.name}
          />
          {error?.name ? (
            <small className="field-error">{error.name.message}</small>
          ) : null}
        </label>
        <label className="field">
          Choice pricing
          <select {...register(`${path}.pricing`)}>
            <option value="extra">Add to base unit price</option>
            <option value="base">Set base unit price</option>
          </select>
        </label>
      </div>
      <label className="option-required">
        <input type="checkbox" {...register(`${path}.required`)} />
        Require a choice when adding this item
      </label>
      <div className="option-choice-list">
        {choices.fields.map((choice, choiceIndex) => (
          <div className="option-choice-row" key={choice.fieldKey}>
            <label className="field">
              Choice {choiceIndex + 1}
              <input
                {...register(`${path}.choices.${choiceIndex}.name`)}
                placeholder="e.g. Gunmetal or Clear glass"
                aria-invalid={!!error?.choices?.[choiceIndex]?.name}
              />
              {error?.choices?.[choiceIndex]?.name ? (
                <small className="field-error">
                  {error.choices[choiceIndex]?.name?.message}
                </small>
              ) : null}
            </label>
            <label className="field">
              {group?.pricing === "base"
                ? "Unit price (NZD, incl. GST)"
                : "Extra / unit (NZD, incl. GST)"}
              <div className="money-input">
                <span>$</span>
                <input
                  inputMode="decimal"
                  {...register(`${path}.choices.${choiceIndex}.price`)}
                  placeholder={
                    group?.pricing === "base" ? "Use base price" : "No extra"
                  }
                  aria-invalid={!!error?.choices?.[choiceIndex]?.price}
                />
              </div>
              {error?.choices?.[choiceIndex]?.price ? (
                <small className="field-error">
                  {error.choices[choiceIndex]?.price?.message}
                </small>
              ) : null}
            </label>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Remove choice ${choiceIndex + 1} from group ${index + 1}`}
              onClick={() => choices.remove(choiceIndex)}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
      </div>
      {error?.choices?.message || error?.choices?.root?.message ? (
        <p className="field-error">
          {error.choices.message || error.choices.root?.message}
        </p>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={choices.fields.length >= 50}
        onClick={() =>
          choices.append({ id: crypto.randomUUID(), name: "", price: "" })
        }
      >
        <Plus size={14} />
        Add choice
      </Button>
      <label className="field">
        Default choice
        <select {...register(`${path}.defaultChoiceId`)}>
          <option value="">Choose on each document</option>
          {group?.defaultChoiceId &&
          !group.choices.some(
            (choice) => choice.id === group.defaultChoiceId,
          ) ? (
            <option value={group.defaultChoiceId}>
              Removed choice — clear the default
            </option>
          ) : null}
          {group?.choices.map((choice, i) => (
            <option key={choice.id} value={choice.id}>
              {choice.name || `Choice ${i + 1}`}
            </option>
          ))}
        </select>
        {error?.defaultChoiceId ? (
          <small className="field-error">{error.defaultChoiceId.message}</small>
        ) : null}
      </label>
    </fieldset>
  );
}
