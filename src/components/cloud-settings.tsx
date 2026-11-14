"use client";
import { useTranslation } from "./language";
import { useState } from "react";
import { Cloud, HardDrive, RefreshCw, LogOut, UploadCloud } from "lucide-react";
import { useWorkspace } from "./workspace-provider";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
export function CloudSettings() {
  const { t } = useTranslation();
  const {
    storage,
    staffEmail,
    canManageSettings,
    saving,
    syncError,
    refresh,
    signOut,
    importDeviceWorkspace,
    workspace,
  } = useWorkspace();
  const [importOpen, setImportOpen] = useState(false);
  const empty = !workspace.documents.length && !workspace.customers.length;
  return (
    <section className="panel cloud-settings">
      <div className="cloud-settings-title">
        {storage === "supabase" ? <Cloud size={23} /> : <HardDrive size={23} />}
        <div>
          <h2>
            {storage === "supabase"
              ? t("Shared Supabase database")
              : t("Saved on this device")}
          </h2>
          <p>
            {storage === "supabase"
              ? `${staffEmail} · ${canManageSettings ? t("Administrator") : t("Staff")}`
              : t(
                  "Cloud storage is not configured yet. Your existing browser records are preserved.",
                )}
          </p>
        </div>
        <span className={`cloud-state ${syncError ? "cloud-state-error" : ""}`}>
          {storage === "supabase"
            ? saving
              ? t("Saving…")
              : syncError
                ? t("Needs attention")
                : t("Connected")
            : t("Local only")}
        </span>
      </div>
      {storage === "supabase" ? (
        <>
          <p className="cloud-settings-description">
            {t(
              "Customers, quotations, invoices and payments are saved to PostgreSQL. Unsaved form edits remain on this device.",
            )}
          </p>
          {syncError ? (
            <p role="alert" className="field-error">
              {t(syncError)}
              {t(" Your changes have not been confirmed as saved.")}
            </p>
          ) : null}
          <div className="cloud-settings-actions">
            <Button
              variant="secondary"
              onClick={() => {
                void refresh();
              }}
              disabled={saving}
            >
              <RefreshCw size={16} />
              {t("Refresh records")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                void signOut();
              }}
              disabled={saving}
            >
              <LogOut size={16} />
              {t("Sign out")}
            </Button>
            {canManageSettings && empty ? (
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => setImportOpen(true)}
              >
                <UploadCloud size={16} />
                {t("Import this device’s records")}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
      <Sheet
        open={importOpen}
        onOpenChange={setImportOpen}
        title={t("Import device records into Supabase?")}
        description={t(
          "An administrator can import into an empty cloud workspace.",
        )}
      >
        <p className="confirmation-description">
          {t(
            "This copies all customers, documents, payments, settings and catalogue entries saved in this browser into your Supabase database. It includes any demo records still present. Check your device backup first. The original browser copy is kept.",
          )}
        </p>
        <div className="sheet-actions">
          <Button
            variant="secondary"
            disabled={saving}
            onClick={() => setImportOpen(false)}
          >
            {t("Go back")}
          </Button>
          <Button
            disabled={saving}
            onClick={async () => {
              if (await importDeviceWorkspace()) setImportOpen(false);
            }}
          >
            {saving ? t("Importing…") : t("Import device records")}
          </Button>
        </div>
      </Sheet>
    </section>
  );
}
