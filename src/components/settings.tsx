"use client";
import Image from "next/image";
import { assetPath } from "@/lib/paths";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Building2,
  Landmark,
  FileText,
  ShieldCheck,
  MonitorSmartphone,
  Download,
  RotateCcw,
  UsersRound,
  Save,
} from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
import { pdfRequestSchema } from "@/lib/validation";
import type { BusinessSettings } from "@/pdf/types";
import { downloadBlob } from "./pdf-preview";
import { CloudSettings } from "./cloud-settings";
import { SettingsNavigation } from "./settings-navigation";
const schema = pdfRequestSchema.shape.business.extend({
  companyName: z
    .string()
    .trim()
    .min(1, "Enter the registered business name.")
    .max(120),
  footerName: z
    .string()
    .trim()
    .min(1, "Enter the footer business name.")
    .max(70),
});
export function Settings() {
  const {
    workspace,
    update,
    notify,
    reset: resetWorkspace,
    storage,
    saving,
    canManageSettings,
  } = useWorkspace();
  const [resetType, setResetType] = useState<"empty" | "demo" | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<BusinessSettings>({
    resolver: zodResolver(schema),
    defaultValues: workspace.business,
  });
  const onSave = handleSubmit(
    async (values) => {
      if (await update((s) => ({ ...s, business: values }))) {
        reset(values);
        notify("Business settings saved.");
      }
    },
    () => notify("Check the highlighted business settings.", true),
  );
  return (
    <div>
      <div className="page-heading">
        <div>
          <p className="eyebrow">MAKE IT YOURS</p>
          <h1>Business settings</h1>
          <p className="page-subtitle">
            The details behind every professional document.
          </p>
        </div>
        <span className="settings-local-pill">
          <MonitorSmartphone size={14} />
          {storage === "supabase" ? "Supabase workspace" : "Local workspace"}
        </span>
      </div>
      <SettingsNavigation active="business" />
      <CloudSettings />
      {!canManageSettings ? (
        <p className="inline-notice">
          Only administrators can change business information and bank details.
        </p>
      ) : null}
      <div className="settings-grid">
        <form className="settings-form" onSubmit={onSave} noValidate>
          <fieldset
            className="settings-fieldset"
            disabled={!canManageSettings || saving}
          >
            <section className="form-section">
              <div className="form-section-heading">
                <span>
                  <Building2 size={17} />
                </span>
                <div>
                  <h2>Business information</h2>
                  <p>Your name. Your branding. Your business.</p>
                </div>
              </div>
              <div className="form-section-body">
                <div className="settings-logo">
                  <Image
                    src={assetPath("/jpglass-logo.png")}
                    alt="JP Glass Balustrades logo"
                    width={72}
                    height={66}
                    style={{ height: "auto" }}
                  />
                  <div>
                    <strong>JP Glass Balustrades logo</strong>
                    <p>Used throughout the app and on exported documents.</p>
                  </div>
                </div>
                <div className="form-grid">
                  <label className="field field-full">
                    Registered business name
                    <input {...register("companyName")} />
                    {errors.companyName ? (
                      <small className="field-error">
                        {errors.companyName.message}
                      </small>
                    ) : null}
                  </label>
                  <label className="field field-full">
                    Document footer name
                    <input {...register("footerName")} />
                    {errors.footerName ? (
                      <small className="field-error">
                        {errors.footerName.message}
                      </small>
                    ) : null}
                  </label>
                  <label className="field">
                    Contact name
                    <input {...register("contactName")} placeholder="Name" />
                  </label>
                  <label className="field">
                    Phone
                    <input
                      type="tel"
                      {...register("phone")}
                      placeholder="Business phone"
                    />
                  </label>
                  <label className="field">
                    Email
                    <input
                      type="email"
                      inputMode="email"
                      {...register("email")}
                      placeholder="Business email"
                    />
                  </label>
                  <label className="field">
                    GST number
                    <input
                      {...register("gstNumber")}
                      placeholder="GST registration number"
                    />
                  </label>
                  <label className="field field-full">
                    Business address
                    <textarea
                      rows={2}
                      {...register("address")}
                      placeholder="Add your business address"
                    />
                  </label>
                </div>
              </div>
            </section>
            <section className="form-section">
              <div className="form-section-heading">
                <span>
                  <Landmark size={17} />
                </span>
                <div>
                  <h2>Bank details</h2>
                  <p>Make it easy for customers to pay.</p>
                </div>
              </div>
              <div className="form-section-body form-grid">
                <label className="field">
                  Bank name
                  <input {...register("bankName")} placeholder="Bank" />
                </label>
                <label className="field">
                  Account name
                  <input
                    {...register("accountName")}
                    placeholder="Account holder"
                  />
                </label>
                <label className="field field-full">
                  Account number
                  <input
                    inputMode="numeric"
                    {...register("accountNumber")}
                    placeholder="00-0000-0000000-00"
                  />
                </label>
              </div>
            </section>
            <section className="form-section">
              <div className="form-section-heading">
                <span>
                  <FileText size={17} />
                </span>
                <div>
                  <h2>Document defaults</h2>
                  <p>A familiar starting point for every project.</p>
                </div>
              </div>
              <div className="form-section-body form-grid">
                <label className="field field-full">
                  Default invoice payment terms
                  <textarea
                    rows={4}
                    {...register("invoiceTerms")}
                    placeholder="Enter your agreed standard payment terms"
                  />
                  <small className="input-hint">
                    Only terms you provide will appear on new documents.
                  </small>
                </label>
                <label className="field field-full">
                  Default quotation terms
                  <textarea
                    rows={4}
                    {...register("quotationTerms")}
                    placeholder="Enter your quotation terms and conditions"
                  />
                </label>
                <label className="field field-full">
                  Footer message
                  <input
                    {...register("footerMessage")}
                    placeholder="A short message for your customer"
                  />
                  {errors.footerMessage ? (
                    <small className="field-error">
                      {errors.footerMessage.message}
                    </small>
                  ) : null}
                </label>
              </div>
            </section>
            <div className="settings-actions">
              <Button
                variant="secondary"
                type="button"
                disabled={!isDirty}
                onClick={() => reset(workspace.business)}
              >
                Discard changes
              </Button>
              <Button type="submit" disabled={isSubmitting || !isDirty}>
                <Save size={16} />
                {isSubmitting ? "Saving…" : "Save settings"}
              </Button>
            </div>
          </fieldset>
        </form>
        <aside className="settings-aside">
          <section className="settings-note">
            <ShieldCheck size={23} />
            <h3>Your original details, preserved.</h3>
            <p>
              Business details and the logo come from your supplied JP Glass
              invoice. Add anything else here when it’s ready.
            </p>
            <p>
              Saved documents keep a snapshot of their business and customer
              details.
            </p>
          </section>
          <section className="settings-note">
            <UsersRound size={22} />
            <h3>Your workspace records</h3>
            <p>
              Saved records use{" "}
              {storage === "supabase"
                ? "your shared Supabase database"
                : "this browser"}
              . Email delivery is not connected yet.
            </p>
            <p>
              {workspace.demo
                ? "The initial customers and documents are fictional demo records."
                : storage === "supabase"
                  ? "Cloud records are shared with authorised JP Glass staff."
                  : "You are working with an empty-start device workspace."}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                downloadBlob(
                  new Blob([JSON.stringify(workspace, null, 2)], {
                    type: "application/json",
                  }),
                  `JPGlass_workspace_${new Date().toISOString().slice(0, 10)}.json`,
                );
                notify("Workspace backup downloaded.");
              }}
            >
              <Download size={14} />
              Export workspace backup
            </Button>
          </section>
          {storage === "local" ? (
            <section className="panel danger-zone">
              <h3>Workspace data</h3>
              <p>
                Start clean or return to the example workspace. Export a backup
                before replacing your current records.
              </p>
              <Button
                type="button"
                variant="secondary"
                className="full-width"
                size="sm"
                onClick={() => setResetType("empty")}
              >
                Start with an empty workspace
              </Button>
              <button
                className="reset-demo-button"
                onClick={() => setResetType("demo")}
              >
                <RotateCcw size={13} />
                Restore demo workspace
              </button>
            </section>
          ) : null}
        </aside>
      </div>
      <Sheet
        open={resetType !== null}
        onOpenChange={(open) => {
          if (!open) setResetType(null);
        }}
        title={
          resetType === "empty"
            ? "Start with an empty workspace?"
            : "Restore the demo workspace?"
        }
        description="This replaces all documents, customers, services, items and business settings on this device."
      >
        <p className="confirmation-description">
          Download a workspace backup first if you want to keep your current
          records. This action cannot be undone.
        </p>
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setResetType(null)}>
            Keep my workspace
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              if (await resetWorkspace(resetType === "empty")) {
                setResetType(null);
                window.location.reload();
              }
            }}
          >
            Replace workspace
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
