"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import {
  installationFormSchema,
  installationFromFields,
} from "@/lib/installations";
import type { BusinessDocument } from "@/lib/model";
import { useWorkspace } from "./workspace-provider";
import { useTranslation } from "./language";
import { Button } from "./ui/button";

export function InstallationForm({ doc }: { doc: BusinessDocument }) {
  const { t } = useTranslation();
  const { update, notify, saving } = useWorkspace();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm({
    resolver: zodResolver(installationFormSchema),
    defaultValues: {
      installationDate: doc.installation?.date || "",
      installationTime: doc.installation?.time || "",
    },
  });
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        const installation = installationFromFields(values);
        if (
          await update((state) => ({
            ...state,
            documents: state.documents.map((current) =>
              current.id === doc.id ? { ...current, installation } : current,
            ),
          }))
        ) {
          reset(values);
          notify(t("Installation schedule saved."));
        }
      })}
    >
      <div className="form-grid">
        <label className="field">
          {t("Installation date")}{" "}
          <span className="optional-label">{t("Optional")}</span>
          <input
            type="date"
            {...register("installationDate")}
            aria-invalid={!!errors.installationDate}
          />
          {errors.installationDate && (
            <small className="field-error">
              {t(errors.installationDate.message)}
            </small>
          )}
        </label>
        <label className="field">
          {t("Installation time")}{" "}
          <span className="optional-label">{t("Optional")}</span>
          <input
            type="time"
            {...register("installationTime")}
            aria-invalid={!!errors.installationTime}
          />
          {errors.installationTime && (
            <small className="field-error">
              {t(errors.installationTime.message)}
            </small>
          )}
        </label>
      </div>
      <p className="input-hint">
        {t(
          "New Zealand time (Pacific/Auckland). Saving a date adds this invoice to the calendar. Clear both fields to remove the schedule.",
        )}
      </p>
      {doc.status === "cancelled" && (
        <p className="input-hint">
          {t("Cancelled invoices are hidden from the calendar.")}
        </p>
      )}
      <div className="installation-actions">
        <Button type="submit" disabled={!isDirty || saving || isSubmitting}>
          {t("Save installation")}
        </Button>
        <Button asChild variant="secondary">
          <Link
            href={`/calendar/${doc.installation ? `?date=${doc.installation.date}` : ""}`}
          >
            <CalendarDays size={16} />
            {t("View calendar")}
          </Link>
        </Button>
      </div>
    </form>
  );
}
