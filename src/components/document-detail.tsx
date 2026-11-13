"use client";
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
  formatDate,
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
            message: "Payment cannot exceed the outstanding balance.",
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
            message: "Choose a valid payment date up to today.",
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
                "This payment can no longer be recorded. Review the current balance.",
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
          notify("Payment recorded. Balance updated.");
          onSaved();
        }
      })}
    >
      <div className="payment-balance">
        <span>Outstanding balance</span>
        <strong>{currency(balance)}</strong>
      </div>
      <label className="field">
        Amount received (NZD)
        <div className="money-input">
          <span>$</span>
          <input inputMode="decimal" {...register("amount")} />
        </div>
        {errors.amount ? (
          <small className="field-error">{errors.amount.message}</small>
        ) : null}
      </label>
      <label className="field">
        Payment date
        <input type="date" max={today()} {...register("date")} />
        {errors.date ? (
          <small className="field-error">{errors.date.message}</small>
        ) : null}
      </label>
      <label className="field">
        Reference <span className="optional-label">Optional</span>
        <input
          {...register("reference")}
          placeholder="Bank or payment reference"
        />
      </label>
      <div className="sheet-actions">
        <Button type="submit" disabled={isSubmitting}>
          <Check size={16} />
          Record payment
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
  const [busy, setBusy] = useState(false);
  const { notify } = useWorkspace();
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`Send ${doc.kind}`}
      description="A professional document, ready to share."
    >
      <div className="form-stack">
        <label className="field">
          Recipient email
          <input
            type="email"
            defaultValue={doc.data.customer.email || ""}
            placeholder="customer@example.com"
          />
        </label>
        <label className="field">
          Subject
          <input
            defaultValue={`${titleFor(doc.kind)} ${doc.data.number} from JP Glass`}
          />
        </label>
        <label className="field">
          Message
          <textarea
            rows={5}
            defaultValue={`Hi${doc.data.customer.name ? ` ${doc.data.customer.name}` : ""},\n\nPlease find your ${doc.kind} attached. Let us know if you have any questions.\n\nThank you,\n${doc.business.contactName || "JP Glass"}`}
          />
        </label>
        <div className="email-attachment">
          <FileText size={23} />
          <span>
            <strong>{pdfFilename(doc)}</strong>
            <small>PDF attachment</small>
          </span>
        </div>
        <div className="inline-notice">
          <InfoIcon />
          <p>
            Email delivery isn’t connected in this local preview. Download the
            PDF and share it from your phone.
          </p>
        </div>
        <Button disabled>
          <Send size={16} />
          Send email
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={async () => {
            try {
              setBusy(true);
              downloadBlob(await fetchPDF(doc), pdfFilename(doc));
              notify("PDF downloaded, ready to share.");
            } catch (e) {
              notify(
                e instanceof Error ? e.message : "Unable to download PDF.",
                true,
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download size={16} />
          {busy ? "Preparing…" : "Download PDF instead"}
        </Button>
      </div>
    </Sheet>
  );
}
function InfoIcon() {
  return <ShieldCheck size={18} />;
}
export function DocumentDetail({ kind, id }: { kind: Kind; id: string }) {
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
        <h1>Document not found</h1>
        <p>This document isn’t in the current device workspace.</p>
        <Button asChild>
          <Link href={routeFor(kind)}>Back to {kind}s</Link>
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
      notify("PDF downloaded.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Unable to download PDF.", true);
    } finally {
      setBusy(false);
    }
  };
  const duplicate = async () => {
    const copy = {
      ...doc,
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
      notify("A new draft is ready.");
      setMore(false);
      router.push(recordHref(kind, saved.id, true));
    }
  };
  const convert = async () => {
    if (doc.status !== "accepted") {
      notify("Accept the quotation before converting it.", true);
      return;
    }
    const previous = workspace.documents.find(
      (d) => d.sourceQuotationId === doc.id,
    );
    if (previous) {
      notify("An invoice already exists for this quotation.");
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
      notify("Draft invoice created. Original quotation preserved.");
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
        if (!current) throw new Error("Invoice no longer exists.");
        const corrected = undoInvoicePayment(current, undoPaymentId);
        return {
          ...state,
          documents: state.documents.map((document) =>
            document.id === doc.id ? corrected : document,
          ),
        };
      })
    ) {
      notify("Payment undone. The balance and status have been updated.");
      setUndoPaymentId(null);
    }
  };
  const deleteDraft = async () => {
    if (await deleteDraftDocument(doc.id, kind)) {
      try {
        sessionStorage.removeItem(`jpglass-editor-${kind}-${doc.id}`);
      } catch {}
      setConfirm(null);
      setMore(false);
      notify(`Draft ${kind} deleted.`);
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
          ? `${titleFor(kind)} marked as issued.`
          : `${titleFor(kind)} ${next}.`,
      );
      setConfirm(null);
      setMore(false);
    }
  };
  return (
    <div className="document-detail-page">
      <Link href={routeFor(kind)} className="back-link">
        <ArrowLeft size={16} />
        {invoice ? "Invoices" : "Quotations"}
      </Link>
      <div className="page-heading detail-heading">
        <div>
          <p className="eyebrow">
            {invoice
              ? "YOUR WORK, CLEARLY ACCOUNTED FOR"
              : "A CLEAR PROPOSAL, READY FOR WHAT’S NEXT"}
          </p>
          <div className="detail-title-row">
            <h1>{doc.data.number}</h1>
            <StatusBadge status={status} />
          </div>
          <p className="page-subtitle">
            {doc.data.projectTitle ||
              `${titleFor(kind)} for ${doc.data.customer.company || doc.data.customer.name || "Customer details not provided"}`}
          </p>
        </div>
        <button
          className="icon-button more-document"
          aria-label="More document actions"
          onClick={() => setMore(true)}
        >
          <Ellipsis />
        </button>
      </div>
      <div className="document-detail-layout">
        <div className="detail-main">
          <section className="panel document-overview">
            <div className="detail-customer">
              <span className="detail-customer-icon">
                <UserRound size={22} />
              </span>
              <div>
                <span>CUSTOMER</span>
                <h2>
                  {doc.data.customer.company ||
                    doc.data.customer.name ||
                    "Customer details not provided"}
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
                  {invoice ? "Issued" : "Quotation date"}
                </span>
                <strong>{formatDate(doc.data.date, true)}</strong>
              </div>
              <div>
                <span>
                  <Clock3 size={14} />
                  {invoice ? "Due date" : "Valid until"}
                </span>
                <strong>
                  {(invoice ? doc.data.dueDate : doc.data.validUntil)
                    ? formatDate(
                        (invoice ? doc.data.dueDate : doc.data.validUntil)!,
                        true,
                      )
                    : "Not specified"}
                </strong>
              </div>
            </div>
            {doc.sourceQuotationId ? (
              <Link
                className="source-quotation"
                href={recordHref("quotation", doc.sourceQuotationId!)}
              >
                <FileText size={15} />
                Created from quotation <ArrowUpRight size={14} />
              </Link>
            ) : null}
          </section>
          <section className="panel detail-services">
            <div className="panel-heading">
              <div>
                <h2>Services & items</h2>
                <p>
                  {doc.data.items.length}{" "}
                  {doc.data.items.length === 1 ? "item" : "items"} ·{" "}
                  {doc.data.pricingMode === "inclusive"
                    ? "GST inclusive"
                    : doc.data.pricingMode === "exempt"
                      ? "GST exempt"
                      : "GST exclusive"}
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
                        Discount {currency(-totals.lines[i].discountCents)}
                      </small>
                      <small>Net {currency(totals.lines[i].totalCents)}</small>
                    </>
                  ) : null}
                </span>
              </div>
            ))}
            <div className="detail-calculations">
              <div>
                <span>
                  {doc.data.pricingMode === "inclusive"
                    ? "Subtotal (incl. GST)"
                    : "Subtotal"}
                </span>
                <strong>{currency(discounts.grossSubtotalCents)}</strong>
              </div>
              <div>
                <span>Total discount</span>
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
                  <span>Subtotal excluding GST</span>
                  <strong>{currency(totals.netCents)}</strong>
                </div>
              ) : null}
              <div>
                <span>
                  {doc.data.pricingMode === "exempt"
                    ? "GST (not applicable)"
                    : `GST (${totals.rate}%)`}
                </span>
                <strong>{currency(totals.gstCents)}</strong>
              </div>
              <div className="detail-grand-total">
                <span>
                  Total {doc.data.pricingMode === "exempt" ? "" : "incl. GST"}
                </span>
                <strong>{currency(totals.totalCents)}</strong>
              </div>
              {invoice && doc.payments.length ? (
                <>
                  <div>
                    <span>Amount paid</span>
                    <strong>{currency(paidCents(doc))}</strong>
                  </div>
                  <div className="detail-balance">
                    <span>Balance due</span>
                    <strong>{currency(balance)}</strong>
                  </div>
                </>
              ) : null}
            </div>
          </section>
          {doc.data.notes || doc.data.terms ? (
            <section className="panel detail-notes">
              <div className="panel-heading">
                <h2>Notes & {invoice ? "payment terms" : "conditions"}</h2>
              </div>
              <div>
                {doc.data.notes ? <p>{doc.data.notes}</p> : null}
                {doc.data.terms ? (
                  <>
                    <h3>{invoice ? "Payment terms" : "Terms & conditions"}</h3>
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
                  <h2>Payment details</h2>
                  <p>The right details, in the right place.</p>
                </div>
                <Landmark size={18} className="subtle-icon" />
              </div>
              <div className="payment-bank-details">
                <div>
                  <span>Bank</span>
                  <strong>{doc.business.bankName || "Not configured"}</strong>
                </div>
                <div>
                  <span>Account name</span>
                  <strong>
                    {doc.business.accountName || "Not configured"}
                  </strong>
                </div>
                <div>
                  <span>Account number</span>
                  <strong>
                    {doc.business.accountNumber || "Not configured"}
                  </strong>
                </div>
                <div>
                  <span>Payment reference</span>
                  <strong>
                    {doc.data.paymentReference || "Not specified"}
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
                  View payment history <span>{doc.payments.length}</span>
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
                <h2>Ready for your next step?</h2>
                <p>A professional finish, a simple tap.</p>
              </div>
            </div>
            <div className="document-actions">
              <Button onClick={() => setPreview(doc)}>
                <Eye size={17} />
                Preview PDF
              </Button>
              <Button variant="secondary" onClick={download} disabled={busy}>
                <Download size={16} />
                {busy ? "Preparing PDF…" : "Download PDF"}
              </Button>
              <Button variant="secondary" onClick={() => setEmail(true)}>
                <Send size={16} />
                Send to customer
              </Button>
              {doc.status === "draft" ? (
                <>
                  <div className="action-divider" />
                  <Button asChild variant="secondary">
                    <Link href={recordHref(kind, doc.id, true)}>
                      <Pencil size={16} />
                      Edit draft
                    </Link>
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirm("issue")}>
                    <CircleCheck size={16} />
                    Mark as issued
                  </Button>
                  {!doc.payments.length ? (
                    <Button
                      variant="ghost"
                      disabled={saving}
                      onClick={() => setConfirm("delete")}
                    >
                      <Trash2 size={16} />
                      Delete draft {kind}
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
                    Undo last payment
                  </Button>
                </>
              ) : null}
              {activeInvoice && balance > 0 ? (
                <>
                  <div className="action-divider" />
                  <Button variant="secondary" onClick={() => setPayment(true)}>
                    <Wallet size={16} />
                    Record payment
                  </Button>
                </>
              ) : null}
              {!invoice && doc.status === "sent" ? (
                <>
                  <div className="action-divider" />
                  <Button
                    variant="secondary"
                    disabled={saving}
                    onClick={() => changeStatus("accepted")}
                  >
                    <Check size={16} />
                    Mark as accepted
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={saving}
                    onClick={() => changeStatus("rejected")}
                  >
                    Mark as rejected
                  </Button>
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
                    Convert to invoice
                  </Button>
                </>
              ) : null}
            </div>
          </div>
          <div className="editor-tip">
            <ShieldCheck size={19} />
            <p>
              {doc.status === "draft"
                ? "This is a draft. Review the details before marking it as issued."
                : "Issued document details are preserved. Duplicate it to prepare a correction."}
            </p>
          </div>
        </aside>
      </div>
      <div className="detail-mobile-actions">
        <Button variant="secondary" onClick={download} disabled={busy}>
          <Download size={16} />
          {busy ? "Preparing…" : "Download"}
        </Button>
        <Button onClick={() => setPreview(doc)}>
          <Eye size={16} />
          Preview PDF
        </Button>
      </div>
      <Sheet
        open={more}
        onOpenChange={setMore}
        title="Document actions"
        description={doc.data.number}
      >
        <div className="action-menu">
          {doc.status === "draft" ? (
            <Link
              href={recordHref(kind, doc.id, true)}
              onClick={() => setMore(false)}
            >
              <Pencil size={18} />
              Edit draft
              <ChevronRight size={16} />
            </Link>
          ) : null}
          <button disabled={saving} onClick={duplicate}>
            <Copy size={18} />
            Duplicate as a new draft
            <ChevronRight size={16} />
          </button>
          <button
            onClick={() => {
              setMore(false);
              setEmail(true);
            }}
          >
            <Send size={18} />
            Send to customer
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
              Mark as issued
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
              Undo last payment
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
              Payment history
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
              Delete draft {kind}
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
              Cancel {kind}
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
            ? `Delete this draft ${kind}?`
            : confirm === "cancel"
              ? `Cancel this ${kind}?`
              : `Mark ${doc.data.number} as issued?`
        }
        description={
          confirm === "delete"
            ? `${doc.data.number} · ${doc.data.customer.company || doc.data.customer.name || "Customer details not provided"}`
            : confirm === "cancel"
              ? "The original record will stay in your workspace."
              : "Issued documents are locked so their original details stay intact."
        }
      >
        <p className="confirmation-description">
          {confirm === "delete"
            ? `This permanently deletes the draft ${kind} and its line items. Your customer record stays in the workspace.${invoice && doc.sourceQuotationId ? " The original quotation is kept." : ""} This cannot be undone.`
            : confirm === "cancel"
              ? "This document will no longer be included in outstanding amounts. You can still view or duplicate it."
              : "Use this after sharing the document with your customer. This action records its status; it does not send an email."}
        </p>
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Go back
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
              ? `Delete draft ${kind}`
              : confirm === "cancel"
                ? `Cancel ${kind}`
                : "Mark as issued"}
          </Button>
        </div>
      </Sheet>
      <Sheet
        open={payment}
        onOpenChange={setPayment}
        title="Record a payment"
        description={`Keep ${doc.data.number} up to date.`}
      >
        <PaymentForm doc={doc} onSaved={() => setPayment(false)} />
      </Sheet>
      <Sheet
        open={history}
        onOpenChange={setHistory}
        title="Payment history"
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
                  <strong>{formatDate(p.date, true)}</strong>
                  <small>
                    {p.reversesPaymentId
                      ? "Payment correction"
                      : paymentsInEffect.some((payment) => payment.id === p.id)
                        ? "Payment received"
                        : "Payment received — undone"}
                  </small>
                  {p.reference ? <small>{p.reference}</small> : null}
                  {p.originalAmountCents !== undefined ? (
                    <small>
                      Original amount: {currency(p.originalAmountCents)}
                      {p.undoneAt
                        ? ` · Undone ${new Intl.DateTimeFormat("en-NZ", { dateStyle: "medium", timeZone: "Pacific/Auckland" }).format(new Date(p.undoneAt))}`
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
                      Undo payment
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
            <p>No payments recorded yet.</p>
          )}
        </div>
      </Sheet>
      <Sheet
        open={undoPaymentId !== null}
        onOpenChange={(open) => {
          if (!open) setUndoPaymentId(null);
        }}
        title="Undo this payment?"
        description="Correct a payment that was recorded by mistake."
      >
        {paymentToUndo ? (
          <>
            <p className="confirmation-description">
              Undo the {currency(paymentToUndo.amountCents)} payment recorded on{" "}
              {formatDate(paymentToUndo.date, true)}
              {paymentToUndo.reference ? ` (${paymentToUndo.reference})` : ""}?
              This payment will be changed to $0.00. The outstanding balance
              will become {currency(balance + paymentToUndo.amountCents)}. Other
              payments stay unchanged.
            </p>
            <p className="input-hint">
              The original amount is kept in payment history with the date it
              was undone. This does not refund money or send an email.
              {doc.data.dueDate && doc.data.dueDate < today()
                ? " This invoice will show as Overdue because its due date has passed."
                : ""}
            </p>
          </>
        ) : (
          <p className="confirmation-description">
            This payment is no longer available to undo. Close this dialog and
            review the latest payment history.
          </p>
        )}
        <div className="sheet-actions">
          <Button variant="secondary" onClick={() => setUndoPaymentId(null)}>
            Keep payment
          </Button>
          <Button disabled={saving || !paymentToUndo} onClick={undoPayment}>
            {saving ? "Saving…" : "Undo payment"}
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
