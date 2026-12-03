"use client";
import { useTranslation } from "./language";
import { recordHref, customerHref } from "@/lib/paths";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Search,
  UsersRound,
  UserRound,
  FileText,
  ReceiptText,
  Layers3,
  Tag,
  MessageSquareText,
  Landmark,
  ShieldCheck,
  Pencil,
  Trash2,
  Eye,
  Save,
  Check,
  Info,
  Clock3,
} from "lucide-react";
import {
  editorSchema,
  dataFromForm,
  type EditorValues,
  type ItemValues,
} from "@/lib/validation";
import {
  type Kind,
  type Customer,
  type BusinessDocument,
  titleFor,
  routeFor,
  today,
  documentTotal,
} from "@/lib/model";
import { calculate, currency, discountSummary } from "@/pdf/calculate";
import { itemDescription } from "@/lib/item-description";
import { documentDraftKey } from "@/lib/demo-storage";
import { useWorkspace } from "./workspace-provider";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";
import { CustomerForm } from "./customer-form";
import { ItemEditor } from "./item-editor";
import { PDFPreview } from "./pdf-preview";
import { installationFromFields } from "@/lib/installations";
import { removeItemGroup, replaceItemGroup } from "@/lib/additional-items";
function formValues(doc?: BusinessDocument): EditorValues {
  const d = doc?.data;
  return {
    customerName: d?.customer.name || "",
    installationDate: doc?.installation?.date || "",
    installationTime: doc?.installation?.time || "",
    company: d?.customer.company || "",
    email: d?.customer.email || "",
    phone: d?.customer.phone || "",
    billingAddress: d?.customer.billingAddress || "",
    siteAddress: d?.siteAddress || "",
    date: d?.date || today(),
    dueDate: (doc?.kind === "quotation" ? d?.validUntil : d?.dueDate) || "",
    projectTitle: d?.projectTitle || "",
    items:
      d?.items.map((item) => ({
        lineId: item.lineId,
        parentLineId: item.parentLineId,
        addonGroupId: item.addonGroupId,
        addonChoiceId: item.addonChoiceId,
        description: item.description,
        catalogId: item.catalogId,
        optionSelections: item.optionSelections?.map((option) => ({
          ...option,
        })),
        colour: item.colour || "",
        quantity: item.quantity,
        unit: item.unit || "",
        unitPrice: (item.unitPriceCents / 100).toFixed(2),
        discountType: item.discount?.type || "none",
        discountValue: item.discount
          ? String(
              item.discount.type === "fixed"
                ? item.discount.value / 100
                : item.discount.value,
            )
          : "0",
      })) || [],
    pricingMode: d?.pricingMode || "exclusive",
    gstRate: String(d?.gstRate ?? 15),
    discountType: d?.discount?.type || "none",
    discountValue: d?.discount
      ? String(
          d.discount.type === "fixed"
            ? d.discount.value / 100
            : d.discount.value,
        )
      : "0",
    notes: d?.notes || "",
    terms: d?.terms || "",
    paymentReference: d?.paymentReference || "",
    paymentInstructions: d?.paymentInstructions || "",
  };
}
export function DocumentEditor({ kind, id }: { kind: Kind; id?: string }) {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const existing = id
    ? workspace.documents.find((d) => d.id === id && d.kind === kind)
    : undefined;
  if (id && !existing)
    return (
      <div className="empty-state">
        <h1>{t("Document not found")}</h1>
        <Link href={routeFor(kind)}>
          {t("Back to ")}
          {t(kind === "invoice" ? "Invoices" : "Quotations")}
        </Link>
      </div>
    );
  if (existing && existing.status !== "draft")
    return (
      <div className="empty-state">
        <ShieldCheck size={30} />
        <h1>{t("This document has been issued.")}</h1>
        <p>
          {t(
            "Its original details are preserved. Duplicate it to prepare a correction.",
          )}
        </p>
        <Button asChild>
          <Link href={recordHref(kind, id!)}>{t("View document")}</Link>
        </Button>
      </div>
    );
  return (
    <EditorForm
      key={`${workspace.draftEpoch}:${id || kind}`}
      kind={kind}
      existing={existing}
    />
  );
}
function EditorForm({
  kind,
  existing,
}: {
  kind: Kind;
  existing?: BusinessDocument;
}) {
  const { t } = useTranslation();
  const { workspace, saveDocument, createNumber, notify } = useWorkspace();
  const router = useRouter();
  const invoice = kind === "invoice";
  const title = titleFor(kind);
  const number = existing?.data.number || createNumber(kind);
  const draftKey = documentDraftKey(workspace.draftEpoch, kind, existing?.id);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<EditorValues>({
    resolver: zodResolver(editorSchema),
    defaultValues: async () => {
      const customerId = new URLSearchParams(window.location.search).get(
        "customer",
      );
      const customer =
        !existing &&
        workspace.customers.find((entry) => entry.id === customerId);
      const defaults = {
        ...formValues(existing),
        customerId: existing?.customerId,
        ...(customer
          ? {
              customerId: customer.id,
              customerName: customer.name,
              company: customer.company,
              email: customer.email,
              phone: customer.phone,
              billingAddress: customer.billingAddress,
              siteAddress: customer.siteAddress,
            }
          : {}),
        terms:
          existing?.data.terms ??
          (invoice
            ? workspace.business.invoiceTerms
            : workspace.business.quotationTerms) ??
          "",
      };
      try {
        const raw = sessionStorage.getItem(draftKey);
        if (raw) {
          const draft = JSON.parse(raw) as EditorValues;
          if (customer && draft.customerId !== customer.id) return defaults;
          return {
            ...defaults,
            ...draft,
            items: Array.isArray(draft.items) ? draft.items : defaults.items,
          };
        }
      } catch {}
      return Promise.resolve(defaults);
    },
  });
  const raw = useWatch({ control });
  const values = { ...formValues(existing), ...raw } as EditorValues;
  const items = values.items || [];
  const [customerOpen, setCustomerOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [itemEdit, setItemEdit] = useState<number | null>(null);
  const [preview, setPreview] = useState<BusinessDocument | null>(null);
  const [showCustomerFields, setShowCustomerFields] = useState(false);
  const [autosaved, setAutosaved] = useState(false);
  const idRef = useRef(existing?.id || "");
  const leaveRef = useRef(false);
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  useEffect(
    () => () => {
      if (dirtyRef.current && !leaveRef.current) {
        try {
          sessionStorage.setItem(draftKey, JSON.stringify(getValues()));
        } catch {}
      }
    },
    [draftKey, getValues],
  );
  useEffect(() => {
    if (!isDirty) return;
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(getValues()));
        setAutosaved(true);
      } catch {}
    }, 500);
    return () => clearTimeout(timer);
  }, [raw, isDirty, draftKey, getValues]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (isDirty && !leaveRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const resize = () =>
      document.documentElement.classList.toggle(
        "keyboard-open",
        window.innerHeight - visual.height > 160,
      );
    visual.addEventListener("resize", resize);
    return () => {
      visual.removeEventListener("resize", resize);
      document.documentElement.classList.remove("keyboard-open");
    };
  }, []);
  const selectCustomer = (c: Customer) => {
    setValue("customerId", c.id, { shouldDirty: true });
    setValue("customerName", c.name, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("company", c.company, { shouldDirty: true });
    setValue("email", c.email, { shouldDirty: true });
    setValue("phone", c.phone, { shouldDirty: true });
    setValue("billingAddress", c.billingAddress, { shouldDirty: true });
    setValue("siteAddress", c.siteAddress, { shouldDirty: true });
    setCustomerOpen(false);
    setShowCustomerFields(false);
  };
  let totals: ReturnType<typeof calculate> | null = null;
  let calculationError = "";
  try {
    if (items.length)
      totals = calculate({
        ...dataFromForm(values, number),
        savedTotals: undefined,
      });
  } catch (e) {
    calculationError =
      e instanceof Error ? e.message : t("Check the amounts entered.");
  }
  const discounts = totals ? discountSummary(totals) : null;
  const buildDoc = (v: EditorValues) => {
    const base = dataFromForm(v, number);
    const data = {
      ...base,
      ...(invoice
        ? { dueDate: v.dueDate || undefined }
        : { validUntil: v.dueDate || undefined }),
    };
    const totals = calculate(data);
    if (!idRef.current) idRef.current = crypto.randomUUID();
    return {
      id: idRef.current,
      kind,
      status: "draft" as const,
      data: { ...data, savedTotals: totals },
      business: { ...(existing?.business || workspace.business) },
      payments: existing?.payments || [],
      createdAt: existing?.createdAt || new Date().toISOString(),
      sourceQuotationId: existing?.sourceQuotationId,
      customerId: v.customerId,
      installation: invoice ? installationFromFields(v) : undefined,
    };
  };
  const submit = handleSubmit(
    async (v) => {
      try {
        const doc = buildDoc(v);
        const saved = await saveDocument(doc);
        if (saved) {
          try {
            sessionStorage.removeItem(draftKey);
          } catch {}
          leaveRef.current = true;
          reset(v);
          notify(t("{v0} saved successfully.", { v0: t(title) }));
          router.push(recordHref(kind, saved.id));
        }
      } catch (e) {
        notify(
          e instanceof Error
            ? e.message
            : t("Unable to save {v0}.", { v0: t(kind) }),
          true,
        );
      }
    },
    () => notify(t("Check the highlighted fields before saving."), true),
  );
  const showPreview = handleSubmit(
    (v) => {
      try {
        setPreview(buildDoc(v));
      } catch (e) {
        notify(
          e instanceof Error ? e.message : t("Check the amounts entered."),
          true,
        );
      }
    },
    () => notify(t("Check the highlighted fields before previewing."), true),
  );
  const customers = workspace.customers.filter((c) =>
    `${c.name} ${c.company} ${c.email}`
      .toLowerCase()
      .includes(customerSearch.toLowerCase()),
  );
  return (
    <div className="editor-page">
      <Link href={routeFor(kind)} className="back-link">
        <ArrowLeft size={16} /> {invoice ? t("Invoices") : t("Quotations")}
      </Link>
      <div className="page-heading editor-heading">
        <div>
          <p className="eyebrow">
            {existing
              ? t("A FEW FINISHING TOUCHES")
              : t("FROM SITE VISIT TO SENT")}
          </p>
          <h1>
            {existing ? t("Edit") : t("New")} {t(kind)}
          </h1>
          <p className="page-subtitle">
            {invoice
              ? t("Make it clear. Make it easy to get paid.")
              : t("Turn your next conversation into a clear proposal.")}
          </p>
        </div>
        <span className="draft-indicator">
          <span />
          {number}
          <small>{t("Draft")}</small>
        </span>
      </div>
      <form onSubmit={submit} className="editor-layout" noValidate>
        <div className="editor-sections">
          <section className="form-section">
            <div className="form-section-heading">
              <span>
                <UserRound size={17} />
              </span>
              <div>
                <h2>{t("Customer details")}</h2>
                <p>{t("Who’s the work for?")}</p>
              </div>
              <span className="section-step">01</span>
            </div>
            <div className="form-section-body">
              <button
                className={`customer-select ${values.customerName ? "customer-selected" : ""}`}
                type="button"
                onClick={() => setCustomerOpen(true)}
              >
                <span className="customer-select-icon">
                  <UsersRound size={20} />
                </span>
                <span>
                  <strong>
                    {values.company ||
                      values.customerName ||
                      t("Select a customer")}
                  </strong>
                  <small>
                    {values.customerName
                      ? values.company
                        ? values.customerName
                        : values.email ||
                          t("Tap to choose a different customer")
                      : t("Choose an existing customer or add someone new")}
                  </small>
                </span>
                <ChevronDown size={17} />
              </button>
              {errors.customerName ? (
                <small className="field-error">
                  {t(errors.customerName.message)}
                </small>
              ) : null}
              <div className="customer-inline-actions">
                <button
                  type="button"
                  onClick={() => setShowCustomerFields(!showCustomerFields)}
                >
                  {showCustomerFields
                    ? t("Hide details")
                    : values.customerName
                      ? t("Edit customer details")
                      : t("Enter details manually")}{" "}
                  <ChevronDown size={12} />
                </button>
                <button type="button" onClick={() => setNewCustomer(true)}>
                  <Plus size={13} />
                  {t("New customer")}
                </button>
              </div>
              {showCustomerFields ? (
                <div className="form-grid customer-fields">
                  <label className="field">
                    {t("Customer name")}{" "}
                    <span className="optional-label">{t("Optional")}</span>
                    <input
                      {...register("customerName")}
                      autoComplete="name"
                      placeholder={t("Full name")}
                    />
                    {errors.customerName ? (
                      <small className="field-error">
                        {t(errors.customerName.message)}
                      </small>
                    ) : null}
                  </label>
                  <label className="field">
                    {t("Company")}
                    <input
                      {...register("company")}
                      placeholder="Optional company"
                    />
                  </label>
                  <label className="field">
                    {t("Email")}
                    <input
                      type="email"
                      inputMode="email"
                      {...register("email")}
                      placeholder="name@example.com"
                    />
                    {errors.email ? (
                      <small className="field-error">
                        {t(errors.email.message)}
                      </small>
                    ) : null}
                  </label>
                  <label className="field">
                    {t("Phone")}
                    <input
                      type="tel"
                      {...register("phone")}
                      placeholder={t("Phone number")}
                    />
                  </label>
                </div>
              ) : null}
              <div className="form-stack">
                <label className="field installation-field">
                  {t("Installation / site address")}{" "}
                  <span className="required-dot">*</span>
                  <textarea
                    rows={2}
                    {...register("siteAddress")}
                    placeholder={t("Where will the work take place?")}
                    required
                    aria-required="true"
                    aria-invalid={!!errors.siteAddress}
                    aria-describedby={
                      errors.siteAddress ? "site-address-error" : undefined
                    }
                  />
                  {errors.siteAddress ? (
                    <small className="field-error" id="site-address-error">
                      {t(errors.siteAddress.message)}
                    </small>
                  ) : null}
                </label>
                {showCustomerFields ? (
                  <label className="field field-full">
                    {t("Billing address")}{" "}
                    <span className="optional-label">{t("Optional")}</span>
                    <textarea
                      rows={2}
                      {...register("billingAddress")}
                      placeholder={t("Street address, suburb, city")}
                    />
                  </label>
                ) : null}
              </div>
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading">
              <span>
                {invoice ? <ReceiptText size={17} /> : <FileText size={17} />}
              </span>
              <div>
                <h2>
                  {t(title)}
                  {t(" information")}
                </h2>
                <p>{t("The important little details.")}</p>
              </div>
              <span className="section-step">02</span>
            </div>
            <div className="form-section-body form-grid">
              <label className="field">
                {t(title)}
                {t(" number")}
                <input value={number} readOnly />
                <small className="input-hint">
                  {t("Assigned when you save")}
                </small>
              </label>
              <label className="field">
                {invoice ? t("Issue") : t("Quotation")}
                {t(" date")}
                <input type="date" {...register("date")} />
                {errors.date ? (
                  <small className="field-error">
                    {t(errors.date.message)}
                  </small>
                ) : null}
              </label>
              <label className="field">
                {invoice ? t("Due date") : t("Valid until")}{" "}
                <span className="optional-label">{t("Optional")}</span>
                <input type="date" {...register("dueDate")} />
                {errors.dueDate ? (
                  <small className="field-error">
                    {t(errors.dueDate.message)}
                  </small>
                ) : null}
              </label>
              {invoice ? (
                <>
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
                  <p className="input-hint field-full">
                    {t(
                      "New Zealand time (Pacific/Auckland). Save the invoice to add it to the installation calendar.",
                    )}
                  </p>
                </>
              ) : null}
              <label className="field">
                {invoice ? t("Reference") : t("Project reference")}{" "}
                <span className="optional-label">{t("Optional")}</span>
                <input
                  {...register("paymentReference")}
                  placeholder={t("Reference number")}
                />
              </label>
              <label className="field field-full">
                {t("Project / pricing table heading")}{" "}
                <span className="optional-label">{t("Optional")}</span>
                <input
                  {...register("projectTitle")}
                  placeholder={t("e.g. POOL FENCE GLASS")}
                />
              </label>
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading">
              <span>
                <Layers3 size={17} />
              </span>
              <div>
                <h2>
                  {t("Services & items")}{" "}
                  <small className="count-badge">{items.length}</small>
                </h2>
                <p>{t("Your work, clearly itemised.")}</p>
              </div>
              <span className="section-step">03</span>
            </div>
            <div className="form-section-body items-section">
              {items.length ? (
                <div className="line-item-list">
                  {items.map((item, i) => {
                    let amount = 0;
                    let itemDiscount = 0;
                    let netAmount = 0;
                    try {
                      const line = calculate({
                        ...dataFromForm(
                          { ...values, items: [item], discountType: "none" },
                          number,
                        ),
                        pricingMode: "exempt",
                      }).lines[0];
                      amount = line.grossCents;
                      itemDiscount = line.discountCents;
                      netAmount = line.totalCents;
                    } catch {}
                    return (
                      <div className="line-item-card" key={i}>
                        <div className="line-item-top">
                          <span className="line-item-index">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <div>
                            <h3>{itemDescription(item)}</h3>
                            <p>
                              {item.quantity}
                              {item.unit ? ` ${item.unit}` : ""} ×{" "}
                              {currency(Number(item.unitPrice || 0) * 100)}
                            </p>
                          </div>
                          <span className="line-amount">
                            <strong>{currency(amount)}</strong>
                            {itemDiscount ? (
                              <>
                                <small className="amount-discount">
                                  {t("Discount ")}
                                  {currency(-itemDiscount)}
                                </small>
                                <small>
                                  {t("Net ")}
                                  {currency(netAmount)}
                                </small>
                              </>
                            ) : null}
                          </span>
                        </div>
                        <div className="line-item-actions">
                          <button type="button" onClick={() => setItemEdit(i)}>
                            <Pencil size={13} />
                            {t("Edit")}
                          </button>
                          <button
                            type="button"
                            aria-label={t("Remove {v0}", {
                              v0: item.description,
                            })}
                            onClick={() =>
                              setValue("items", removeItemGroup(items, i), {
                                shouldDirty: true,
                                shouldValidate: true,
                              })
                            }
                          >
                            <Trash2 size={13} />
                            {t("Remove")}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="items-empty">
                  <span>
                    <Layers3 size={26} strokeWidth={1.5} />
                  </span>
                  <strong>{t("A clear scope starts here.")}</strong>
                  <p>
                    {t("Add your services, materials or installation work.")}
                    <br />
                    {t("You set the details. We’ll handle the numbers.")}
                  </p>
                </div>
              )}
              <Button
                type="button"
                variant="secondary"
                className="add-item-button"
                onClick={() => setItemEdit(-1)}
              >
                <Plus size={17} />
                {t("Add item")}
              </Button>
              {errors.items ? (
                <small className="field-error">
                  {t(
                    errors.items.message ||
                      errors.items.root?.message ||
                      t("Check your line items."),
                  )}
                </small>
              ) : null}
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading">
              <span>
                <Tag size={17} />
              </span>
              <div>
                <h2>{t("Discounts & GST")}</h2>
                <p>{t("Accurate down to the last cent.")}</p>
              </div>
              <span className="section-step">04</span>
            </div>
            <div className="form-section-body form-grid">
              <label className="field">
                {t("Pricing basis")}
                <select {...register("pricingMode")}>
                  <option value="exclusive">{t("GST exclusive")}</option>
                  <option value="inclusive">{t("GST inclusive")}</option>
                  <option value="exempt">{t("GST exempt")}</option>
                </select>
                <small className="input-hint">
                  {t(
                    "Saved service and item prices exclude GST. Use GST exclusive to add GST to those prices.",
                  )}
                </small>
              </label>
              <label className="field">
                {t("GST rate (%)")}
                <input
                  inputMode="decimal"
                  {...register("gstRate")}
                  disabled={values.pricingMode === "exempt"}
                />
                {errors.gstRate ? (
                  <small className="field-error">
                    {t(errors.gstRate.message)}
                  </small>
                ) : null}
              </label>
              <label className="field">
                {t("Overall discount")}
                <select {...register("discountType")}>
                  <option value="none">{t("No discount")}</option>
                  <option value="percentage">{t("Percentage (%)")}</option>
                  <option value="fixed">{t("Fixed amount ($)")}</option>
                </select>
              </label>
              <label className="field">
                {t("Discount value")}{" "}
                {values.discountType === "percentage" ? "(%)" : "($)"}
                <input
                  inputMode="decimal"
                  {...register("discountValue")}
                  disabled={values.discountType === "none"}
                />
                {errors.discountValue ? (
                  <small className="field-error">
                    {t(errors.discountValue.message)}
                  </small>
                ) : null}
              </label>
              <p className="helper-text field-full">
                <Info size={14} />
                {t(
                  "Item discounts are applied first, then your overall discount.",
                )}
              </p>
            </div>
          </section>
          <section className="form-section">
            <div className="form-section-heading">
              <span>
                <MessageSquareText size={17} />
              </span>
              <div>
                <h2>{invoice ? t("Notes & payment") : t("Notes & terms")}</h2>
                <p>{t("The finishing touches, in your own words.")}</p>
              </div>
              <span className="section-step">05</span>
            </div>
            <div className="form-section-body form-grid">
              <label className="field field-full">
                {t("Customer notes")}
                <textarea
                  rows={3}
                  {...register("notes")}
                  placeholder={t("A note for your customer…")}
                />
              </label>
              <label className="field field-full">
                {invoice ? t("Payment terms") : t("Terms & conditions")}
                <textarea
                  rows={3}
                  {...register("terms")}
                  placeholder={
                    invoice
                      ? t("Add the agreed payment terms")
                      : t("Add the terms for this quotation")
                  }
                />
                <small className="input-hint">
                  {t("No default terms have been assumed.")}
                </small>
              </label>
              {invoice ? (
                <>
                  <div className="bank-detail-box field-full">
                    <Landmark size={21} />
                    <div>
                      <strong>
                        {workspace.business.bankName || t("Bank account")}
                      </strong>
                      <span>
                        {workspace.business.accountName ||
                          t("Account name not configured")}
                      </span>
                      <span>
                        {workspace.business.accountNumber ||
                          t("Account number not configured")}
                      </span>
                    </div>
                    <Link
                      href="/settings"
                      aria-label={t("Edit business bank details")}
                    >
                      <Pencil size={15} />
                    </Link>
                  </div>
                  <label className="field field-full">
                    {t("Additional payment instructions")}
                    <textarea
                      rows={2}
                      {...register("paymentInstructions")}
                      placeholder={t(
                        "Anything else your customer needs to know?",
                      )}
                    />
                  </label>
                </>
              ) : null}
            </div>
          </section>
        </div>
        <aside className="editor-summary">
          <section className="panel summary-card">
            <div className="panel-heading">
              <div>
                <h2>
                  {t(title)}
                  {t(" summary")}
                </h2>
                <p>{t("The numbers, all in one place.")}</p>
              </div>
              <span className="currency-label">NZD</span>
            </div>
            <div className="summary-lines">
              <div>
                <span>
                  {values.pricingMode === "inclusive"
                    ? t("Subtotal (incl. GST)")
                    : t("Subtotal")}
                </span>
                <strong>{currency(discounts?.grossSubtotalCents || 0)}</strong>
              </div>
              <div>
                <span>{t("Total discount")}</span>
                <strong>
                  {currency(
                    discounts?.totalDiscountCents
                      ? -discounts.totalDiscountCents
                      : 0,
                  )}
                </strong>
              </div>
              {values.pricingMode === "inclusive" ? (
                <div>
                  <span>{t("Excluding GST")}</span>
                  <strong>{currency(totals?.netCents || 0)}</strong>
                </div>
              ) : null}
              <div>
                <span>
                  {values.pricingMode === "exempt"
                    ? t("GST (not applicable)")
                    : `GST (${values.gstRate || 15}%)`}
                </span>
                <strong>{currency(totals?.gstCents || 0)}</strong>
              </div>
              <div className="summary-total">
                <span>
                  {t("Total ")}
                  {values.pricingMode === "exempt" ? "" : t("incl. GST")}
                </span>
                <strong>{currency(totals?.totalCents || 0)}</strong>
              </div>
            </div>
            {calculationError ? (
              <p className="calculation-error">{t(calculationError)}</p>
            ) : null}
            <div className="summary-note">
              <ShieldCheck size={14} />
              <span>{t("Precise calculations. Professional documents.")}</span>
            </div>
            <div className="summary-desktop-actions">
              <Button
                type="submit"
                disabled={isSubmitting || !!calculationError}
              >
                <Save size={16} />
                {t("Save draft")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={showPreview}
                disabled={isSubmitting || !!calculationError}
              >
                <Eye size={16} />
                {t("Preview PDF")}
              </Button>
            </div>
          </section>
          <div className="editor-tip">
            <span>
              <FileText size={19} />
            </span>
            <div>
              <strong>{t("Your branding, every time.")}</strong>
              <p>{t("PDFs include your saved business details.")}</p>
            </div>
          </div>
          <p className="autosave-note">
            <span className="small-dot" />
            {autosaved
              ? t("Unsaved changes kept on this device")
              : t("Unsaved edits stay on this device")}
          </p>
        </aside>
        <div className="editor-actionbar">
          <div className="actionbar-total">
            <span>
              {t("Total ")}
              <small>NZD</small>
            </span>
            <strong>{currency(totals?.totalCents || 0)}</strong>
          </div>
          <div className="actionbar-buttons">
            <Button
              type="submit"
              variant="secondary"
              disabled={isSubmitting || !!calculationError}
            >
              <Save size={16} />
              {isSubmitting ? t("Saving…") : t("Save draft")}
            </Button>
            <Button
              type="button"
              onClick={showPreview}
              disabled={isSubmitting || !!calculationError}
            >
              <Eye size={16} />
              {t("Preview PDF")}
            </Button>
          </div>
        </div>
      </form>
      <Sheet
        open={customerOpen}
        onOpenChange={setCustomerOpen}
        title={t("Select a customer")}
        description={t("Find a familiar name or add someone new.")}
      >
        <div className="search-field">
          <Search size={18} />
          <input
            type="search"
            aria-label={t("Search customers")}
            placeholder={t("Search name or company…")}
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
          />
        </div>
        <div className="customer-options">
          {customers.map((c) => (
            <button
              type="button"
              className="customer-option"
              onClick={() => selectCustomer(c)}
              key={c.id}
            >
              <span className="option-icon">
                <UserRound size={20} />
              </span>
              <span>
                <strong>
                  {c.company ||
                    c.name ||
                    c.siteAddress ||
                    c.email ||
                    t("Unnamed customer")}
                </strong>
                <small>{c.company ? c.name : c.email || t("Customer")}</small>
              </span>
              {(c.name || c.company) &&
              values.customerName === c.name &&
              values.company === c.company ? (
                <Check size={18} />
              ) : (
                <ChevronRight size={17} />
              )}
            </button>
          ))}
        </div>
        {!customers.length ? (
          <p className="no-results">{t("No matching customers.")}</p>
        ) : null}
        <Button
          className="full-width"
          variant="secondary"
          onClick={() => {
            setCustomerOpen(false);
            setNewCustomer(true);
          }}
        >
          <Plus size={16} />
          {t("Add new customer")}
        </Button>
      </Sheet>
      <Sheet
        open={newCustomer}
        onOpenChange={setNewCustomer}
        title={t("New customer")}
        description={t("Add their details without losing your place.")}
      >
        <CustomerForm
          onCancel={() => setNewCustomer(false)}
          onSaved={(c) => {
            selectCustomer(c);
            setNewCustomer(false);
          }}
        />
      </Sheet>
      <Sheet
        open={itemEdit !== null}
        onOpenChange={(open) => {
          if (!open) setItemEdit(null);
        }}
        title={
          itemEdit !== null && itemEdit >= 0 ? t("Edit item") : t("Add an item")
        }
        description={t("A clear description. Your price. The rest adds up.")}
      >
        {itemEdit !== null ? (
          <ItemEditor
            key={itemEdit}
            item={itemEdit >= 0 ? items[itemEdit] : undefined}
            relatedItems={
              itemEdit >= 0 && items[itemEdit].lineId
                ? items.filter(
                    (line) => line.parentLineId === items[itemEdit].lineId,
                  )
                : []
            }
            onCancel={() => setItemEdit(null)}
            onSave={(item) => {
              setValue(
                "items",
                replaceItemGroup(
                  items,
                  itemEdit,
                  item,
                  item.lineId || crypto.randomUUID(),
                ),
                { shouldDirty: true, shouldValidate: true },
              );
              setItemEdit(null);
            }}
          />
        ) : null}
      </Sheet>
      {preview ? (
        <PDFPreview doc={preview} onClose={() => setPreview(null)} />
      ) : null}
    </div>
  );
}
