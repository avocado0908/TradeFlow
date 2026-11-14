"use client";
import { useTranslation } from "./language";
import { InstallationForm } from "./installation-form";
import { itemDescription } from "@/lib/item-description";
import { recordHref, customerHref } from "@/lib/paths";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  Ellipsis,
  Eye,
  Download,
  Send,
  Copy,
  Pencil,
  Wallet,
  CircleCheck,
  Clock3,
  UserRound,
  MapPin,
  CalendarDays,
  FileText,
  ReceiptText,
  Landmark,
  Ban,
  Check,
  Mail,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useWorkspace } from "./workspace-provider";
import { StatusBadge } from "./document-card";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
import { PDFPreview, fetchPDF, downloadBlob, pdfFilename } from "./pdf-preview";
import {
  type Kind,
  type BusinessDocument,
  documentStatus,
  documentTotal,
  documentBalance,
  routeFor,
  titleFor,
  today,
  paidCents,
  activePayments,
  undoInvoicePayment,
} from "@/lib/model";
import { calculate, currency, discountSummary } from "@/pdf/calculate";
import { toCents } from "@/lib/validation";
const paymentSchema = z.object({
  amount: z
    .string()
    .regex(
      /^\d+(\.\d{1,2})?$/,
      "Enter an amount with up to two decimal places.",
    )
    .refine((v) => Number(v) > 0, "Enter a payment above zero."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  reference: z.string().max(150),
});
function PaymentForm({
  doc,
  onSaved,
}: {
  doc: BusinessDocument;
  onSaved: () => void;
}) {
  const { t, date, language } = useTranslation();
  const { update, notify } = useWorkspace();
  const balance = documentBalance(doc);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof paymentSchema>>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      amount: (balance / 100).toFixed(2),
      date: today(),
      reference: "",
    },
  });
  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (v) => {
        const cents = toCents(v.amount);
        if (cents > balance) {
          setError("amount", {
            message: t("Payment cannot exceed the outstanding balance."),
          });
          return;
        }
        const date = new Date(v.date + "T12:00:00Z");
        if (
          Number.isNaN(date.valueOf()) ||
          date.toISOString().slice(0, 10) !== v.date ||
          v.date > today()
        ) {
          setError("date", {
            message: t("Choose a valid payment date up to today."),
          });
          return;
        }
        const payment = {
          id: crypto.randomUUID(),
          amountCents: cents,
          date: v.date,
          reference: v.reference,
        };
        if (
          await update((s) => {
            const current = s.documents.find((d) => d.id === doc.id);
            if (
              !current ||
              current.status === "draft" ||
              current.status === "cancelled" ||
              cents > documentBalance(current)
            )
              throw new Error(
                t(
                  "This payment can no longer be recorded. Review the current balance.",
                ),
              );
            return {
              ...s,
              documents: s.documents.map((d) =>
                d.id === doc.id
                  ? {
                      ...d,
                      payments: [...d.payments, payment],
                      data: {
                        ...d.data,
                        amountPaidCents: paidCents(d) + cents,
                      },
                    }
                  : d,
              ),
            };
          })
        ) {
          notify(t("Payment recorded. Balance updated."));
          onSaved();
        }
      })}
    >
      <div className="payment-balance">
        <span>{t("Outstanding balance")}</span>
        <strong>{currency(balance)}</strong>
      </div>
      <label className="field">
        {t("Amount received (NZD)")}
        <div className="money-input">
          <span>$</span>
          <input inputMode="decimal" {...register("amount")} />
        </div>
        {errors.amount ? (
          <small className="field-error">{t(errors.amount.message)}</small>
        ) : null}
      </label>
      <label className="field">
        {t("Payment date")}
        <input type="date" max={today()} {...register("date")} />
        {errors.date ? (
          <small className="field-error">{t(errors.date.message)}</small>
        ) : null}
      </label>
      <label className="field">
        {t("Reference ")}
        <span className="optional-label">{t("Optional")}</span>
        <input
          {...register("reference")}
          placeholder={t("Bank or payment reference")}
        />
      </label>
      <div className="sheet-actions">
        <Button type="submit" disabled={isSubmitting}>
          <Check size={16} />
          {t("Record payment")}
        </Button>
      </div>
    </form>
  );
}
function EmailSheet({
  doc,
  onClose,
}: {
  doc: BusinessDocument;
  onClose: () => void;
}) {
  const { t, date, language } = useTranslation();
  const [busy, setBusy] = useState(false);
  const { notify } = useWorkspace();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("Send {v0}", { v0: t(doc.kind) })}
      description={t("A professional document, ready to share.")}
    >
      <div className="form-stack">
        {doc.kind === "invoice" ? (
          <section className="installation-send">
            <h3>{t("Installation schedule")}</h3>
            <InstallationForm doc={doc} />
          </section>
        ) : null}
        <label className="field">
          {t("Recipient email")}
          <input
            type="email"
            defaultValue={doc.data.customer.email || ""}
            placeholder="customer@example.com"
          />
        </label>
        <label className="field">
          {t("Subject")}
          <input
            defaultValue={`${titleFor(doc.kind)} ${doc.data.number} from JP Glass`}
          />
        </label>
        <label className="field">
          {t("Message")}
          <textarea
            rows={5}
            defaultValue={`Hi${doc.data.customer.name ? ` ${doc.data.customer.name}` : ""},\n\nPlease find your ${doc.kind} attached. Let us know if you have any questions.\n\nThank you,\n${doc.business.contactName || "JP Glass"}`}
          />
        </label>
        <div className="email-attachment">
          <FileText size={23} />
          <span>
            <strong>{pdfFilename(doc)}</strong>
            <small>{t("PDF attachment")}</small>
          </span>
        </div>
        <div className="inline-notice">
          <InfoIcon />
          <p>
            {t(
              "Email delivery isn’t connected in this local preview. Download the PDF and share it from your phone.",
            )}
          </p>
        </div>
        <Button disabled>
          <Send size={16} />
          {t("Send email")}
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            try {
              setBusy(true);
              downloadBlob(await fetchPDF(doc), pdfFilename(doc));
              notify(t("PDF downloaded, ready to share."));
            } catch (e) {
              notify(
                e instanceof Error ? e.message : t("Unable to download PDF."),
                true,
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download size={16} />
          {busy ? t("Preparing…") : t("Download PDF instead")}
        </Button>
      </div>
    </Sheet>
  );
}
function InfoIcon() {
  return <ShieldCheck size={18} />;
}
export function DocumentDetail({ kind, id }: { kind: Kind; id: string }) {
  const { t, date, language } = useTranslation();
  const {
    workspace,
    update,
    saveDocument,
    deleteDraftDocument,
    notify,
    saving,
  } = useWorkspace();
  const router = useRouter();
  const [preview, setPreview] = useState<BusinessDocument | null>(null);
  const [more, setMore] = useState(false);
  const [payment, setPayment] = useState(false);
  const [history, setHistory] = useState(false);
  const [undoPaymentId, setUndoPaymentId] = useState<string | null>(null);
  const [email, setEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"cancel" | "issue" | "delete" | null>(
    null,
  );
  const doc = workspace.documents.find((d) => d.id === id && d.kind === kind);
  if (!doc)
    return (
      <div className="empty-state">
        <h1>{t("Document not found")}</h1>
        <p>{t("This document isn’t in the current device workspace.")}</p>
        <Button asChild>
          <Link href={routeFor(kind)}>
            {t("Back to ")}
            {t(kind === "invoice" ? "Invoices" : "Quotations")}
          </Link>
        </Button>
      </div>
    );
  const status = documentStatus(doc);
  const totals = calculate(doc.data);
  const discounts = discountSummary(totals);
  const invoice = kind === "invoice";
  const balance = documentBalance(doc);
  const paymentsInEffect = activePayments(doc);
  const paymentToUndo = paymentsInEffect.find(
    (payment) => payment.id === undoPaymentId,
  );
  const activeInvoice =
    invoice && doc.status !== "draft" && doc.status !== "cancelled";
  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      downloadBlob(await fetchPDF(doc), pdfFilename(doc));
      notify(t("PDF downloaded."));
    } catch (e) {
      notify(
        e instanceof Error ? e.message : t("Unable to download PDF."),
        true,
      );
    } finally {
      setBusy(false);
    }
  };
  const duplicate = async () => {
    const copy = {
      ...doc,
      installation: null,
      id: crypto.randomUUID(),
      status: "draft" as const,
      business: { ...workspace.business },
      payments: [],
      createdAt: new Date().toISOString(),
      sourceQuotationId: undefined,
      data: {
        ...doc.data,
        number: "",
        date: today(),
        dueDate: undefined,
        validUntil: undefined,
        amountPaidCents: 0,
      },
    };
    const saved = await saveDocument(copy);
    if (saved) {
      notify(t("A new draft is ready."));
      setMore(false);
      router.push(recordHref(kind, saved.id, true));
    }
  };
  const convert = async () => {
    if (doc.status !== "accepted") {
      notify(t("Accept the quotation before converting it."), true);
      return;
    }
    const previous = workspace.documents.find(
      (d) => d.sourceQuotationId === doc.id,
    );
    if (previous) {
      notify(t("An invoice already exists for this quotation."));
      router.push(recordHref("invoice", previous.id));
      return;
    }
    const converted: BusinessDocument = {
      ...doc,
      id: crypto.randomUUID(),
      kind: "invoice",
      status: "draft",
      payments: [],
      createdAt: new Date().toISOString(),
      sourceQuotationId: doc.id,
      data: {
        ...doc.data,
        number: "",
        date: today(),
        validUntil: undefined,
        dueDate: undefined,
        terms: workspace.business.invoiceTerms || "",
        amountPaidCents: 0,
      },
    };
    const saved = await saveDocument(converted);
    if (saved) {
      notify(t("Draft invoice created. Original quotation preserved."));
      router.push(recordHref("invoice", saved.id, true));
    }
  };
  const undoPayment = async () => {
    if (!undoPaymentId) return;
    if (
      await update((state) => {
        const current = state.documents.find(
          (document) => document.id === doc.id,
        );
        if (!current) throw new Error(t("Invoice no longer exists."));
        const corrected = undoInvoicePayment(current, undoPaymentId);
        return {
          ...state,
          documents: state.documents.map((document) =>
            document.id === doc.id ? corrected : document,
          ),
        };
      })
    ) {
      notify(t("Payment undone. The balance and status have been updated."));
      setUndoPaymentId(null);
    }
  };
  const deleteDraft = async () => {
    if (await deleteDraftDocument(doc.id, kind)) {
      try {
        sessionStorage.removeItem(`jpglass-editor-${t(kind)}-${doc.id}`);
      } catch {}
      setConfirm(null);
      setMore(false);
      notify(t("Draft {v0} deleted.", { v0: t(kind) }));
      router.replace(routeFor(kind));
    }
  };
  const changeStatus = async (next: BusinessDocument["status"]) => {
    if (
      await update((s) => ({
        ...s,
        documents: s.documents.map((d) =>
          d.id === doc.id ? { ...d, status: next } : d,
        ),
      }))
    ) {
      notify(
        next === "sent"
          ? t("{v0} marked as issued.", { v0: t(titleFor(kind)) })
          : t("{v0} {v1}.", { v0: t(titleFor(kind)), v1: t(next) }),
      );
      setConfirm(null);
      setMore(false);
    }
  };
  return (
    <div className="document-detail-page">
      <Link href={routeFor(kind)} className="back-link">
        <ArrowLeft size={16} />
        {invoice ? t("Invoices") : t("Quotations")}
      </Link>
      <div className="page-heading detail-heading">
        <div>
          <p className="eyebrow">
            {invoice
              ? t("YOUR WORK, CLEARLY ACCOUNTED FOR")
              : t("A CLEAR PROPOSAL, READY FOR WHAT’S NEXT")}
          </p>
          <div className="detail-title-row">
            <h1>{doc.data.number}</h1>
            <StatusBadge status={status} />
          </div>
          <p className="page-subtitle">
            {doc.data.projectTitle ||
              t("{v0} for {v1}", {
                v0: t(titleFor(kind)),
                v1:
                  doc.data.customer.company ||
                  doc.data.customer.name ||
                  t("Customer details not provided"),
              })}
          </p>
        </div>
        <button
          className="icon-button more-document"
          aria-label={t("More document actions")}
          onClick={() => setMore(true)}
        >
          <Ellipsis />
        </button>
      </div>
      <div className="document-detail-layout">
        <div className="detail-main">
          {invoice ? (
            <section className="panel installation-panel">
              <div className="panel-heading">
                <div>
                  <h2>{t("Installation schedule")}</h2>
                  <p>
                    {t(
                      "Plan this project and track its payment in the calendar.",
                    )}
                  </p>
                </div>
              </div>
              <div className="installation-panel-body">
                <InstallationForm
                  key={JSON.stringify(doc.installation)}
                  doc={doc}
                />
              </div>
            </section>
          ) : null}
          <section className="panel document-overview">
            <div className="detail-customer">
              <span className="detail-customer-icon">
                <UserRound size={22} />
              </span>
              <div>
                <span>{t("CUSTOMER")}</span>
                <h2>
                  {doc.data.customer.company ||
                    doc.data.customer.name ||
                    t("Customer details not provided")}
                </h2>
                {doc.data.customer.company ? (
                  <p>{doc.data.customer.name}</p>
                ) : null}
                <p>{doc.data.customer.email}</p>
                {doc.data.customer.phone ? (
                  <p>{doc.data.customer.phone}</p>
                ) : null}
              </div>
            </div>
            {doc.data.siteAddress ? (
              <div className="detail-site">
                <MapPin size={16} />
                <p>{doc.data.siteAddress}</p>
              </div>
            ) : null}
            <div className="detail-dates">
              <div>
                <span>
                  <CalendarDays size={14} />
                  {invoice ? t("Issued") : t("Quotation date")}
                </span>
                <strong>{date(doc.data.date, true)}</strong>
              </div>
              <div>
                <span>
                  <Clock3 size={14} />
                  {invoice ? t("Due date") : t("Valid until")}
                </span>
                <strong>
                  {(invoice ? doc.data.dueDate : doc.data.validUntil)
                    ? date(
                        (invoice ? doc.data.dueDate : doc.data.validUntil)!,
                        true,
                      )
                    : t("Not specified")}
                </strong>
              </div>
            </div>
            {doc.sourceQuotationId ? (
              <Link
                className="source-quotation"
                href={recordHref("quotation", doc.sourceQuotationId!)}
              >
                <FileText size={15} />
                {t("Created from quotation ")}
                <ArrowUpRight size={14} />
              </Link>
            ) : null}
          </section>
          <section className="panel detail-services">
            <div className="panel-heading">
              <div>
                <h2>{t("Services & items")}</h2>
                <p>
                  {doc.data.items.length}{" "}
                  {doc.data.items.length === 1 ? "item" : "items"} ·{" "}
                  {doc.data.pricingMode === "inclusive"
                    ? t("GST inclusive")
                    : doc.data.pricingMode === "exempt"
                      ? t("GST exempt")
                      : t("GST exclusive")}
                </p>
              </div>
              <span className="currency-label">NZD</span>
            </div>
            {doc.data.items.map((item, i) => (
              <div className="detail-service" key={i}>
                <span className="line-item-index">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{itemDescription(item)}</h3>
                  <p>
                    {item.quantity}
                    {item.unit ? ` ${item.unit}` : ""} ×{" "}
                    {currency(item.unitPriceCents)}
                  </p>
                </div>
                <span className="line-amount">
                  <strong>{currency(totals.lines[i].grossCents)}</strong>
                  {totals.lines[i].discountCents ? (
                    <>
                      <small className="amount-discount">
                        {t("Discount ")}
                        {currency(-totals.lines[i].discountCents)}
                      </small>
                      <small>
                        {t("Net ")}
                        {currency(totals.lines[i].totalCents)}
                      </small>
                    </>
                  ) : null}
                </span>
              </div>
            ))}
            <div className="detail-calculations">
              <div>
                <span>
                  {doc.data.pricingMode === "inclusive"
                    ? t("Subtotal (incl. GST)")
                    : t("Subtotal")}
                </span>
                <strong>{currency(discounts.grossSubtotalCents)}</strong>
              </div>
              <div>
                <span>{t("Total discount")}</span>
                <strong>
                  {currency(
                    discounts.totalDiscountCents
                      ? -discounts.totalDiscountCents
                      : 0,
                  )}
                </strong>
              </div>
              {doc.data.pricingMode === "inclusive" ? (
                <div>
                  <span>{t("Subtotal excluding GST")}</span>
                  <strong>{currency(totals.netCents)}</strong>
                </div>
              ) : null}
              <div>
                <span>
                  {doc.data.pricingMode === "exempt"
                    ? t("GST (not applicable)")
                    : `GST (${totals.rate}%)`}
                </span>
                <strong>{currency(totals.gstCents)}</strong>
              </div>
              <div className="detail-grand-total">
                <span>
                  {t("Total ")}
                  {doc.data.pricingMode === "exempt" ? "" : t("incl. GST")}
                </span>
                <strong>{currency(totals.totalCents)}</strong>
              </div>
              {invoice && doc.payments.length ? (
                <>
                  <div>
                    <span>{t("Amount paid")}</span>
                    <strong>{currency(paidCents(doc))}</strong>
                  </div>
                  <div className="detail-balance">
                    <span>{t("Balance due")}</span>
                    <strong>{currency(balance)}</strong>
                  </div>
                </>
              ) : null}
            </div>
          </section>
          {doc.data.notes || doc.data.terms ? (
            <section className="panel detail-notes">
              <div className="panel-heading">
                <h2>
                  {t("Notes & ")}
                  {invoice ? t("payment terms") : "conditions"}
                </h2>
              </div>
              <div>
                {doc.data.notes ? <p>{doc.data.notes}</p> : null}
                {doc.data.terms ? (
                  <>
                    <h3>
                      {invoice ? t("Payment terms") : t("Terms & conditions")}
                    </h3>
                    <p>{doc.data.terms}</p>
                  </>
                ) : null}
              </div>
            </section>
          ) : null}
          {invoice ? (
            <section className="panel detail-payment">
              <div className="panel-heading">
                <div>
                  <h2>{t("Payment details")}</h2>
                  <p>{t("The right details, in the right place.")}</p>
                </div>
                <Landmark size={18} className="subtle-icon" />
              </div>
              <div className="payment-bank-details">
                <div>
                  <span>{t("Bank")}</span>
                  <strong>
                    {doc.business.bankName || t("Not configured")}
                  </strong>
                </div>
                <div>
                  <span>{t("Account name")}</span>
                  <strong>
                    {doc.business.accountName || t("Not configured")}
                  </strong>
                </div>
                <div>
                  <span>{t("Account number")}</span>
                  <strong>
                    {doc.business.accountNumber || t("Not configured")}
                  </strong>
                </div>
                <div>
                  <span>{t("Payment reference")}</span>
                  <strong>
                    {doc.data.paymentReference || t("Not specified")}
                  </strong>
                </div>
              </div>
              {doc.data.paymentInstructions ? (
                <p className="payment-instructions">
                  {doc.data.paymentInstructions}
                </p>
              ) : null}
              {doc.payments.length ? (
                <button
                  className="payment-history-link"
                  onClick={() => setHistory(true)}
                >
                  <Clock3 size={16} />
                  {t("View payment history ")}
                  <span>{doc.payments.length}</span>
                  <ChevronRight size={15} />
                </button>
              ) : null}
            </section>
          ) : null}
        </div>
        <aside className="detail-sidebar">
          <div className="panel document-action-panel">
            <div className="panel-heading">
              <div>
                <h2>{t("Ready for your next step?")}</h2>
                <p>{t("A professional finish, a simple tap.")}</p>
              </div>
            </div>
            <div className="document-actions">
              <Button onClick={() => setPreview(doc)}>
                <Eye size={17} />
                {t("Preview PDF")}
              </Button>
              <Button variant="secondary" onClick={download} disabled={busy}>
                <Download size={16} />
                {busy ? t("Preparing PDF…") : t("Download PDF")}
              </Button>
              <Button variant="secondary" onClick={() => setEmail(true)}>
                <Send size={16} />
                {t("Send to customer")}
              </Button>
              {doc.status === "draft" ? (
                <>
                  <div className="action-divider" />
                  <Button asChild variant="secondary">
                    <Link href={recordHref(kind, doc.id, true)}>
                      <Pencil size={16} />
                      {t("Edit draft")}
                    </Link>
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm("issue")}>
                    <CircleCheck size={16} />
                    {t("Mark as issued")}
                  </Button>
                  {!doc.payments.length ? (
                    <Button
                      variant="ghost"
                      disabled={saving}
                      onClick={() => setConfirm("delete")}
                    >
                      <Trash2 size={16} />
                      {t("Delete draft ")}
                      {t(kind)}
                    </Button>
                  ) : null}
                </>
              ) : null}
              {invoice && status === "paid" && paymentsInEffect.length ? (
                <>
                  <div className="action-divider" />
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={() =>
                      setUndoPaymentId(
                        paymentsInEffect[paymentsInEffect.length - 1].id,
                      )
                    }
                  >
                    <Wallet size={16} />
                    {t("Undo last payment")}
                  </Button>
                </>
              ) : null}
              {activeInvoice && balance > 0 ? (
                <>
                  <div className="action-divider" />
                  <Button variant="secondary" onClick={() => setPayment(true)}>
                    <Wallet size={16} />
                    {t("Record payment")}
                  </Button>
                </>
              ) : null}
              {!invoice &&
              (doc.status === "sent" || doc.status === "cancelled") ? (
                <>
                  <div className="action-divider" />
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={() => changeStatus("accepted")}
                  >
                    <Check size={16} />
                    {t("Mark as accepted")}
                  </Button>
                  {doc.status === "sent" ? (
                    <Button
                      variant="ghost"
                      disabled={saving}
                      onClick={() => changeStatus("rejected")}
                    >
                      {t("Mark as rejected")}
                    </Button>
                  ) : null}
                </>
              ) : null}
              {!invoice && doc.status === "accepted" ? (
                <>
                  <div className="action-divider" />
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={convert}
                  >
                    <ReceiptText size={16} />
                    {t("Convert to invoice")}
                  </Button>
                </>
              ) : null}
            </div>
          </div>
          <div className="editor-tip">
            <ShieldCheck size={19} />
            <p>
              {doc.status === "draft"
                ? t(
                    "This is a draft. Review the details before marking it as issued.",
                  )
                : t(
                    "Issued document details are preserved. Duplicate it to prepare a correction.",
                  )}
            </p>
          </div>
        </aside>
      </div>
      <div className="detail-mobile-actions">
        <Button variant="secondary" onClick={download} disabled={busy}>
          <Download size={16} />
          {busy ? t("Preparing…") : t("Download")}
        </Button>
        <Button onClick={() => setPreview(doc)}>
          <Eye size={16} />
          {t("Preview PDF")}
        </Button>
      </div>
      <Sheet
        open={more}
        onOpenChange={setMore}
        title={t("Document actions")}
        description={doc.data.number}
      >
        <div className="action-menu">
          {doc.status === "draft" ? (
            <Link
              href={recordHref(kind, doc.id, true)}
              onClick={() => setMore(false)}
            >
              <Pencil size={18} />
              {t("Edit draft")}
              <ChevronRight size={16} />
            </Link>
          ) : null}
          <button disabled={saving} onClick={duplicate}>
            <Copy size={18} />
            {t("Duplicate as a new draft")}
            <ChevronRight size={16} />
          </button>
          <button
            onClick={() => {
              setMore(false);
              setEmail(true);
            }}
          >
            <Send size={18} />
            {t("Send to customer")}
            <ChevronRight size={16} />
          </button>
          {doc.status === "draft" ? (
            <button
              onClick={() => {
                setMore(false);
                setConfirm("issue");
              }}
            >
              <CircleCheck size={18} />
              {t("Mark as issued")}
              <ChevronRight size={16} />
            </button>
          ) : null}
          {invoice && status === "paid" && paymentsInEffect.length ? (
            <button
              disabled={saving}
              onClick={() => {
                setMore(false);
                setUndoPaymentId(
                  paymentsInEffect[paymentsInEffect.length - 1].id,
                );
              }}
            >
              <Wallet size={18} />
              {t("Undo last payment")}
              <ChevronRight size={16} />
            </button>
          ) : null}
          {invoice && doc.payments.length ? (
            <button
              onClick={() => {
                setMore(false);
                setHistory(true);
              }}
            >
              <Clock3 size={18} />
              {t("Payment history")}
              <ChevronRight size={16} />
            </button>
          ) : null}
          {!invoice && doc.status === "cancelled" ? (
            <button disabled={saving} onClick={() => changeStatus("accepted")}>
              <Check size={18} />
              {t("Mark as accepted")}
              <ChevronRight size={16} />
            </button>
          ) : null}
          {doc.status === "draft" && !doc.payments.length ? (
            <button
              className="danger-text"
              disabled={saving}
              onClick={() => {
                setMore(false);
                setConfirm("delete");
              }}
            >
              <Trash2 size={18} />
              {t("Delete draft ")}
              {t(kind)}
              <ChevronRight size={16} />
            </button>
          ) : null}
          {doc.status !== "cancelled" &&
          !doc.payments.length &&
          doc.status !== "draft" ? (
            <button
              className="danger-text"
              onClick={() => {
                setMore(false);
                setConfirm("cancel");
              }}
            >
              <Ban size={18} />
              {t("Cancel ")}
              {t(kind)}
              <ChevronRight size={16} />
            </button>
          ) : null}
        </div>
      </Sheet>
      <Sheet
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={
          confirm === "delete"
            ? t("Delete this draft {v0}?", { v0: t(kind) })
            : confirm === "cancel"
              ? t("Cancel this {v0}?", { v0: t(kind) })
              : t("Mark {v0} as issued?", { v0: doc.data.number })
        }
        description={
          confirm === "delete"
            ? `${doc.data.number} · ${doc.data.customer.company || doc.data.customer.name || t("Customer details not provided")}`
            : confirm === "cancel"
              ? t("The original record will stay in your workspace.")
              : t(
                  "Issued documents are locked so their original details stay intact.",
                )
        }
      >
        <p className="confirmation-description">
          {confirm === "delete"
            ? t(
                "This permanently deletes the draft {v0} and its line items. Your customer record stays in the workspace.{v1} This cannot be undone.",
                {
                  v0: t(kind),
                  v1:
                    invoice && doc.sourceQuotationId
                      ? " The original quotation is kept."
                      : "",
                },
              )
            : confirm === "cancel"
              ? t(
                  "This document will no longer be included in outstanding amounts. You can still view or duplicate it.",
                )
              : t(
                  "Use this after sharing the document with your customer. This action records its status; it does not send an email.",
                )}
        </p>
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            {t("Go back")}
          </Button>
          <Button
            disabled={saving}
            variant={
              confirm === "cancel" || confirm === "delete"
                ? "destructive"
                : "default"
            }
            onClick={() =>
              confirm === "delete"
                ? deleteDraft()
                : changeStatus(confirm === "cancel" ? "cancelled" : "sent")
            }
          >
            {confirm === "delete"
              ? t("Delete draft {v0}", { v0: t(kind) })
              : confirm === "cancel"
                ? t("Cancel {v0}", { v0: t(kind) })
                : t("Mark as issued")}
          </Button>
        </div>
      </Sheet>
      <Sheet
        open={payment}
        onOpenChange={setPayment}
        title={t("Record a payment")}
        description={t("Keep {v0} up to date.", { v0: doc.data.number })}
      >
        <PaymentForm doc={doc} onSaved={() => setPayment(false)} />
      </Sheet>
      <Sheet
        open={history}
        onOpenChange={setHistory}
        title={t("Payment history")}
        description={doc.data.number}
      >
        <div className="payment-history">
          {doc.payments.length ? (
            doc.payments.map((p) => (
              <div key={p.id}>
                <span className="option-icon">
                  <CircleCheck size={19} />
                </span>
                <span>
                  <strong>{date(p.date, true)}</strong>
                  <small>
                    {p.reversesPaymentId
                      ? t("Payment correction")
                      : paymentsInEffect.some((payment) => payment.id === p.id)
                        ? t("Payment received")
                        : t("Payment received — undone")}
                  </small>
                  {p.reference ? <small>{p.reference}</small> : null}
                  {p.originalAmountCents !== undefined ? (
                    <small>
                      {t("Original amount: ")}
                      {currency(p.originalAmountCents)}
                      {p.undoneAt
                        ? t(" · Undone {v0}", {
                            v0: new Intl.DateTimeFormat(
                              language === "en" ? "en-NZ" : "zh-CN",
                              {
                                dateStyle: "medium",
                                timeZone: "Pacific/Auckland",
                              },
                            ).format(new Date(p.undoneAt)),
                          })
                        : ""}
                    </small>
                  ) : null}
                  {activeInvoice &&
                  paymentsInEffect.some((payment) => payment.id === p.id) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={() => {
                        setHistory(false);
                        setUndoPaymentId(p.id);
                      }}
                    >
                      {t("Undo payment")}
                    </Button>
                  ) : null}
                </span>
                <b>
                  {currency(
                    p.reversesPaymentId ? -p.amountCents : p.amountCents,
                  )}
                </b>
              </div>
            ))
          ) : (
            <p>{t("No payments recorded yet.")}</p>
          )}
        </div>
      </Sheet>
      <Sheet
        open={undoPaymentId !== null}
        onOpenChange={(open) => {
          if (!open) setUndoPaymentId(null);
        }}
        title={t("Undo this payment?")}
        description={t("Correct a payment that was recorded by mistake.")}
      >
        {paymentToUndo ? (
          <>
            <p className="confirmation-description">
              {t("Undo the ")}
              {currency(paymentToUndo.amountCents)}
              {t(" payment recorded on")} {date(paymentToUndo.date, true)}
              {paymentToUndo.reference ? ` (${paymentToUndo.reference})` : ""}
              {t(
                "? This payment will be changed to $0.00. The outstanding balance will become",
              )}{" "}
              {currency(balance + paymentToUndo.amountCents)}
              {t(". Other payments stay unchanged.")}
            </p>
            <p className="input-hint">
              {t(
                "The original amount is kept in payment history with the date it was undone. This does not refund money or send an email.",
              )}
              {doc.data.dueDate && doc.data.dueDate < today()
                ? t(
                    " This invoice will show as Overdue because its due date has passed.",
                  )
                : ""}
            </p>
          </>
        ) : (
          <p className="confirmation-description">
            {t(
              "This payment is no longer available to undo. Close this dialog and review the latest payment history.",
            )}
          </p>
        )}
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setUndoPaymentId(null)}>
            {t("Keep payment")}
          </Button>
          <Button disabled={saving || !paymentToUndo} onClick={undoPayment}>
            {saving ? t("Saving…") : t("Undo payment")}
          </Button>
        </div>
      </Sheet>
      {email ? <EmailSheet doc={doc} onClose={() => setEmail(false)} /> : null}
      {preview ? (
        <PDFPreview doc={preview} onClose={() => setPreview(null)} />
      ) : null}
    </div>
  );
}
