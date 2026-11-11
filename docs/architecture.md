# Application architecture and delivery phases

## Current implementation

Next.js App Router with strict TypeScript and Tailwind CSS. UI primitives follow shadcn conventions and use Radix Dialog/Slot; Lucide supplies icons. React Hook Form and Zod validate editor/customer/settings inputs. Geist and the extracted JP Glass logo are local assets.

- `src/app`: route entry points, root layout, error/loading states, global styles and the local PDF route.
- `src/components`: mobile/desktop app shell, dashboard, document list/detail/editor, customer screens, settings and PDF preview.
- `src/components/ui`: reusable Button and accessible modal/bottom-sheet primitives.
- `src/lib/model.ts`: typed workspace, customer, document and payment models; date/status helpers.
- `src/lib/validation.ts`: reusable Zod validation and conversion from decimal form values to cents.
- `src/lib/demo.ts`: clearly fictional demonstration records, separate from business facts.
- `src/components/workspace-provider.tsx`: current local persistence boundary. Saves return an explicit success/failure; failed writes do not update the visible records. This provider should be replaced with authenticated server persistence in Phase 2.
- `src/pdf`: preserved, server-only reference-layout templates, measurement and shared decimal calculations.

Records contain a business/customer/item/terms snapshot. Draft edits replace that draft's snapshot; issued documents expose duplication and cancellation, not silent edits. Payments are separate append-only entries in the local document record. Conversion copies an accepted quotation into a new linked invoice and leaves the original quotation unchanged. Document numbers are allocated on save within this device workspace; they are not globally unique across devices/tabs until the backend counter is implemented.

Live totals use the same pure decimal calculation function as PDF export. The local PDF API validates input, recalculates totals and verifies optional stored snapshots. PDF.js is lazy-loaded and renders visible pages to canvas for mobile compatibility; actual PDF generation remains on the server with `@react-pdf/renderer`.

## Phase 2: shared persistence and staff access

Before live business use, implement PostgreSQL/Neon and Drizzle migrations with these tables:

| Table | Purpose and key relationships |
| --- | --- |
| users / accounts / sessions | Auth.js identity, allowed staff, admin/staff roles, sessions |
| customers | Customer/contact/site details and created-by user |
| quotations | Unique server number, status, dates, immutable issued snapshot, creator |
| quotation_items | Ordered items linked to quotation, quantity decimal, integer-cent prices and discounts |
| invoices | Unique server number, optional source quotation foreign key, status, dates, snapshot, creator |
| invoice_items | Ordered items linked to invoice |
| payments | Invoice foreign key, amount cents, date, reference, recorded-by user |
| business_settings | Admin-controlled legal name/contact/GST/bank/default terms |
| document_counters | Transactional numbering per document type |
| document_email_logs | Document/user link, recipient, idempotency key, provider ID, send result |
| audit_logs | Actor, action, entity, timestamp and relevant before/after metadata |

Use unique constraints on document numbers and email idempotency keys; indexes on customer, status, date, creator and source-quotation references. Avoid floating-point database fields for money. Use database transactions for numbering, conversion and payment recording. Add a source-quotation uniqueness rule if only one invoice may be created per quotation. Read customer history by customer ID rather than the name-based matching used in this UI prototype.

Authenticate at each route/action boundary, enforce roles server-side, load snapshots from authorized database records, and remove browser-supplied business/total authority. Restrict settings to admins. Add supported staff account recovery and issued-document correction/cancellation rules. Add audit logs for edits, issue/cancel, conversion, payments, settings and emails. Keep all records private.

## Phase 3: connected documents and email

Preserve the existing invoice/quotation layouts. Replace the local-only PDF gate with staff-session authorization and a document-ID-based export endpoint. Add Resend server-side with a verified JP Glass sending address, per-document idempotency, persisted send status and failure handling. Email success must be shown only after provider acceptance and logged in the database.

Confirm any business email/address/default terms/validity periods with JP Glass. None have been invented. A separate quotation reference can replace the invoice-derived quotation styling when provided.

## Phase 4: production verification and Vercel

Configure Neon, Auth.js provider/secrets and Resend through server environment variables. Commit migrations and apply them before deploying to `app.jpglass.co.nz`. Verify authorization, historical snapshots, parallel numbering/payment/conversion transactions, multi-page PDFs, email retries and physical iOS Safari/Android Chrome flows. Do not treat the current local prototype as a production deployment.
