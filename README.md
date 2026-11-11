# JP Glass Manager

Mobile-first Next.js application for the JP Glass quotation and invoice workflow, with the existing reference-based PDF templates preserved.

## Start the website

Requires Node.js 22 or newer.

```sh
cd /Users/taeheeoh/my-app/jpglass-management-system
npm ci
npm run dev
```

Open **http://127.0.0.1:3000**. The home route opens `/dashboard`. No environment variables or external accounts are needed for this first phase.

## Implemented in Phase 1

- Mobile app shell, safe-area-aware five-item bottom navigation, Create and More sheets, and collapsible desktop sidebar.
- Dashboard with live metrics, recent documents, payment overview, and invoice follow-up.
- Invoice and quotation lists, search, status filters, sorting, desktop tables and pagination.
- Reusable invoice/quotation editor with searchable customer selection, inline customer creation, item cards, service suggestions, item editing sheets, live discounts and GST, and sticky save/preview actions.
- Device-local drafts and form recovery, draft-only editing, immutable document/business snapshots, duplication, issued/cancelled states, accepted quotation conversion, and payment recording/history.
- Customer creation, editing, search and document history.
- Business settings and JSON workspace backup export.
- Local server-side A4 PDF generation, mobile canvas previews and PDF downloads, using the supplied original JP Glass invoice design.

The app starts with explicitly fictional demo customers/documents, marked **Demo workspace**. Settings → **Start with an empty workspace** removes the demo records after confirmation. Export a backup before replacing records. Data is saved in this browser's `localStorage`; in-progress forms use `sessionStorage`. Different browser origins and devices have separate workspaces. Clearing browser storage removes these local records. This is a functional local UI preview, not the production backend.

**Remaining backend work:** Neon/PostgreSQL, Drizzle migrations, Auth.js staff authentication and roles, server-authoritative CRUD and numbering, audit logs, Resend delivery and sending logs, and production deployment. The Send Email sheet explains that email delivery is not connected and offers a PDF download; it never pretends to send a message. No real email is sent from this phase.

`POST /api/pdf` validates input with Zod and recalculates financial totals on the server. During Phase 1 it accepts only same-origin, loopback-host requests in development. It returns 503 in production until staff authentication is implemented. Do not enable this endpoint publicly by removing the development guard; connect authorization and load immutable records server-side first.

## Checks

```sh
npm run typecheck
npm test
npm run build
npm run pdf:samples
```

The production build uses Next.js's supported Webpack builder. Next.js development uses Turbopack. The PDF.js viewer and worker are loaded only for previews; `public/pdf.worker.min.mjs` is copied from the installed `pdfjs-dist` version and must be updated alongside that dependency. The Geist font is served locally, so development and builds do not fetch web fonts.

15 automated tests cover money, tax modes, discount validation, document statuses, empty/demo workspaces and PDF output. Browser checks covered mobile invoice creation → discounts → save → PDF preview → download, quotation conversion, payment recording, customer creation, and responsive layouts. Viewport checks are not a substitute for testing on physical iOS and Android devices. UI screenshots are in `output/web/`.

See `docs/architecture.md` for the implementation boundary and next phases.

## PDF templates

## Reference and fidelity

Primary reference: `JP-glass-invoice -template.pdf`, supplied on 11 November 2026. It contains one A4 invoice page. The logo is extracted directly from that PDF in `assets/jpglass-logo.png`. Both exports preserve its Helvetica typography, logo placement, cyan divider, two-column information grid, navy pricing header, pale-blue striped rows, highlighted total, notes box and business footer. Template styles are independent of any future web interface.

No separate quotation reference was available. The quotation template uses the invoice design with quotation headings, a quotation number and optional validity date. It can be revised when that reference is supplied.

Business defaults in `src/pdf/business-settings.ts` come exclusively from the reference: company and footer names, Jun, phone, GST number, ASB account name and number, and the thank-you message. Verify these settings before issuing live documents. There are no invented addresses, email addresses, legal terms, payment deadlines or deposit policies. Supply optional values through `BusinessSettings` and the document data; unspecified fields remain empty or are omitted. Customer/project details appear only in sample input, never business defaults. Test terms in the multi-page sample are explicitly marked as test text.

The supplied invoice's numbers conflict: 9 × $440 is $3,960; its subtotal is $4,000 and its line amount is $4,600. Templates retain the design and calculate consistent amounts from actual inputs. The sample therefore shows $3,960 + $594 GST = $4,554; it is not a reissue of invoice 1151.

## Run

Requires Node.js 22 or newer.

```sh
npm ci
npm run typecheck
npm test
npm run pdf:samples
```

Generated examples are in `output/pdf/`: invoice, quotation and a 42-item multi-page invoice with discounts, payment and test terms. They are previews, not documents for issuance.

## Server integration

```tsx
import { generatePDF } from './src/pdf/render.js';
import { referenceBusiness } from './src/pdf/business-settings.js';

// First authenticate, authorize access, and load the saved document snapshot.
const { buffer, filename, contentType } = await generatePDF(
  'invoice', // or 'quotation'
  savedDocument,
  savedBusinessSnapshot ?? referenceBusiness,
);
// Return buffer with Content-Type contentType and an inline (preview) or
// attachment (download) Content-Disposition using filename.
```

`InvoicePDF` and `QuotationPDF` are separate React PDF entry points with a shared reference layout. `generatePDF` embeds the locally extracted logo and returns PDF bytes and a safe filename. It makes no external requests. Use a Node server runtime, not an Edge runtime. Include `assets/jpglass-logo.png` in deployment output tracing if the host does not automatically trace the URL-based file read. Do not expose this generator through an unauthenticated endpoint.

Store business, customer, item, terms and calculation snapshots when issuing a document; render historical documents from those snapshots. Pass `savedTotals` to reject exports whose totals no longer agree with the authoritative stored calculations. The optional snapshot is useful for draft previews; require it in your issued-document export service. The PDF module itself does not persist documents. The Phase 1 website stores drafts locally; authentication, database access and email delivery remain backend work.

## Input and calculation rules

See `src/pdf/types.ts`. All monetary inputs and fixed discounts use integer NZD cents. Quantities are decimal strings with up to six decimal places. Percentage values use percentage points (10 means 10%). Prices are interpreted according to `exclusive`, `inclusive` or `exempt` pricing mode. GST defaults to a configurable 15%.

Calculation order: round quantity × unit rate to cents; subtract each rounded item discount; sum line totals; subtract the document discount; calculate GST; calculate the final total. Rounding uses decimal arithmetic and half-up rounding. In inclusive mode GST is extracted from the discounted total; in exempt mode it is zero. Displayed line amounts use the selected input pricing basis, and summary labels identify inclusive subtotals. Discounts exceeding their base, unsafe amounts, invalid dates and invalid payments stop export.

A4 pages repeat the logo, business/customer grid and table header. Rows stay intact, totals stay together, and notes/terms can continue over multiple pages. Long header values expand the grid with measured line breaks. Excessive header content and any single line item too tall for a page are rejected with an error instead of clipped. Descriptions have a 1,200-character limit; split a larger specification into multiple items or notes. The reference Helvetica font supports its Latin text; other scripts require embedding a suitable font and updating text measurement.

## Visual verification

Examples were rendered and visually inspected, including quotation, payments, repeated page headers and continued terms. Optional layout checks use PyMuPDF:

```sh
python3 -m venv /tmp/jpglass-pdf-venv
/tmp/jpglass-pdf-venv/bin/pip install pymupdf
/tmp/jpglass-pdf-venv/bin/python scripts/verify-pdfs.py
```

React PDF's wrapping and fixed-header behavior follows its [official documentation](https://react-pdf.org/advanced).
