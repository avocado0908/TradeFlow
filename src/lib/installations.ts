import { z } from "zod";
import { documentBalance, paidCents, type BusinessDocument } from "./model";

export const installationDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid installation date.")
  .refine((value) => {
    const date = new Date(value + "T12:00:00Z");
    return (
      !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
    );
  }, "Choose a valid installation date.");
export const installationTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a valid installation time.");
export const installationSchema = z.object({
  date: installationDate,
  time: z.union([installationTime, z.literal("")]).default(""),
});
export type Installation = z.infer<typeof installationSchema>;
export const installationFields = {
  installationDate: z.union([installationDate, z.literal("")]).optional(),
  installationTime: z.union([installationTime, z.literal("")]).optional(),
};
export const installationFormSchema = z
  .object(installationFields)
  .superRefine((value, ctx) => {
    if (value.installationTime && !value.installationDate)
      ctx.addIssue({
        code: "custom",
        path: ["installationDate"],
        message: "Choose an installation date before adding a time.",
      });
  });
export function installationFromFields(value: {
  installationDate?: string;
  installationTime?: string;
}): Installation | null {
  const fields = installationFormSchema.parse(value);
  return fields.installationDate
    ? installationSchema.parse({
        date: fields.installationDate,
        time: fields.installationTime || "",
      })
    : null;
}
export function scheduledInstallations(documents: BusinessDocument[]) {
  return documents
    .filter(
      (doc) =>
        doc.kind === "invoice" &&
        doc.status !== "cancelled" &&
        doc.installation,
    )
    .sort(
      (a, b) =>
        `${a.installation!.date} ${a.installation!.time || "99:99"}`.localeCompare(
          `${b.installation!.date} ${b.installation!.time || "99:99"}`,
        ) || a.data.number.localeCompare(b.data.number),
    );
}
export function installationPaymentStatus(
  doc: BusinessDocument,
): "Paid" | "Partially paid" | "Unpaid" {
  if (documentBalance(doc) <= 0) return "Paid";
  return paidCents(doc) > 0 ? "Partially paid" : "Unpaid";
}
