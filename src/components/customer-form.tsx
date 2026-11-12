"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useWorkspace } from "./workspace-provider";
import { Button } from "./ui/button";
import type { Customer } from "@/lib/model";
const schema = z.object({
  name: z.string().trim().min(1, "Enter the customer’s name.").max(100),
  company: z.string().max(100),
  email: z.union([z.email("Enter a valid email address."), z.literal("")]),
  phone: z.string().max(40),
  billingAddress: z.string().max(300),
  siteAddress: z.string().max(300),
  notes: z.string().max(2000),
});
type Values = z.infer<typeof schema>;
export function CustomerForm({
  customer,
  onSaved,
  onCancel,
}: {
  customer?: Customer;
  onSaved: (customer: Customer) => void;
  onCancel?: () => void;
}) {
  const { saveCustomer, notify } = useWorkspace();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: customer || {
      name: "",
      company: "",
      email: "",
      phone: "",
      billingAddress: "",
      siteAddress: "",
      notes: "",
    },
  });
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        const c = { ...values, id: customer?.id || crypto.randomUUID() };
        if (await saveCustomer(c)) {
          notify(customer ? "Customer updated." : "Customer added.");
          onSaved(c);
        }
      })}
    >
      <div className="form-grid">
        <label className="field field-full">
          Customer name <span className="required-dot">*</span>
          <input
            autoComplete="name"
            {...register("name")}
            placeholder="Full name"
            aria-invalid={!!errors.name}
          />
          {errors.name ? (
            <small className="field-error">{errors.name.message}</small>
          ) : null}
        </label>
        <label className="field field-full">
          Company <span className="optional-label">Optional</span>
          <input
            {...register("company")}
            placeholder="Company name"
            autoComplete="organization"
          />
        </label>
        <label className="field">
          Email
          <input
            type="email"
            inputMode="email"
            {...register("email")}
            placeholder="name@example.com"
            autoComplete="email"
          />
          {errors.email ? (
            <small className="field-error">{errors.email.message}</small>
          ) : null}
        </label>
        <label className="field">
          Phone
          <input
            type="tel"
            inputMode="tel"
            {...register("phone")}
            placeholder="Phone number"
            autoComplete="tel"
          />
        </label>
        <label className="field field-full">
          Installation address
          <textarea
            rows={2}
            {...register("siteAddress")}
            placeholder="Where will the work take place?"
          />
        </label>
        <label className="field field-full">
          Billing address <span className="optional-label">Optional</span>
          <textarea
            rows={2}
            {...register("billingAddress")}
            placeholder="Street address, suburb, city"
            autoComplete="street-address"
          />
        </label>
        <label className="field field-full">
          Internal notes{" "}
          <span className="optional-label">Not shown on PDFs</span>
          <textarea
            rows={2}
            {...register("notes")}
            placeholder="Anything useful to remember"
          />
        </label>
      </div>
      <div className="sheet-actions">
        {onCancel ? (
          <Button variant="secondary" type="button" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving…"
            : customer
              ? "Save customer"
              : "Add customer"}
        </Button>
      </div>
    </form>
  );
}
