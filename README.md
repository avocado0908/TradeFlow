# JP Glass Manager

A mobile-first quotation and invoice website, built with Next.js and designed to run on **GitHub Pages**. The original JP Glass invoice design is preserved in exported PDFs.

## Publish on GitHub Pages

1. Open this repository's **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Open **Actions → Deploy JP Glass Manager to GitHub Pages**. It runs on pushes to `main`; use **Run workflow** if needed.
4. Wait for both **build** and **deploy** to finish. Open the URL shown in the deployment job.

For the standard project URL, the website is at:

**https://avocado0908.github.io/jpglass-management-system/**

The workflow installs dependencies, checks types, runs tests, builds Next.js to `out/`, and publishes that artifact. It gets the repository base path from GitHub Pages so links, fonts, logo and PDF worker work under the project subdirectory. It also supports a custom-domain base path supplied by Pages. No deployment tokens need to be added manually; the deployment job uses GitHub's scoped Pages/OIDC permissions.

If the site shows this README, it is using GitHub's branch/Jekyll publishing instead of the application workflow. Select **GitHub Actions** as the publishing source and run the deployment workflow.

## Run locally

Requires Node.js 24 (the version used by CI).

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:3000**. With no Supabase configuration, the device-local workspace runs without external accounts. To enable shared cloud records and staff sign-in, follow [Supabase setup](docs/SUPABASE_SETUP.md).

Use the header language selector to switch between **English** and **中文 (Simplified Chinese)**.
The choice is saved in this browser and works with light or dark mode. Interface labels, actions,
date displays and common validation messages are translated; entered customer/service data and
exported PDF documents retain their original content. Switching languages preserves in-progress forms.

On mobile, **Doc** opens a menu for Quotations and Invoices, and **Calendar** sits beside **Create**.
New quotations and invoices default to GST-exclusive pricing; catalogue prices exclude GST. Existing saved documents retain their pricing setting.

**Calendar** shows invoice installation bookings with customer/site details, invoice totals and live payment status.
Add an optional installation date and time in the invoice editor, invoice details or Send to customer sheet.
Schedules use New Zealand local time and can be changed after issue without editing invoice prices.
Shared workspaces require the installation-calendar migration in [Supabase setup](docs/SUPABASE_SETUP.md).

To build the exact GitHub project-path export locally:

```sh
NEXT_PUBLIC_BASE_PATH=/jpglass-management-system npm run build
```

`next build` writes static files to `out/`. Serve them with any static web server under the matching base path. `next start` is not used for an exported site.

## What works

- Safe-area-aware mobile bottom navigation, Create/More sheets and a collapsible desktop sidebar.
- Dashboard with calculated metrics, recent documents and payment overview.
- Invoice/quotation search, status filters, sorting, desktop tables and pagination.
- Customer selection and creation, reusable document editor, item cards and editing sheets.
- Fractional quantities, item/document discounts, GST-inclusive/exclusive/exempt pricing and precise live totals.
- Draft saving, form recovery, issued-document protection, duplication and cancellation.
- Accepted quotation conversion, payment recording and payment history.
- Confirmed deletion of quotations and invoices in any status, with shared-workspace audit records.
- Customer management/history, business settings and workspace JSON backup export.
- **Browser-generated quotation/invoice PDFs**, with mobile canvas previews and downloads. No server or PDF API is required.

Dynamic records use static routes such as `/invoices/view/?id=...`, `/invoices/edit/?id=...` and `/customers/view/?id=...`. These links can be refreshed directly on GitHub Pages; document IDs are read in the browser.

## Shared PostgreSQL storage (optional)

Customers, quotations, invoices and payments can now be saved in **Supabase PostgreSQL**, with authenticated admin/staff access. Apply the included migration, enrol your staff and add the two public GitHub Actions repository variables described in **[Create and connect Supabase](docs/SUPABASE_SETUP.md)**. No live project is created or linked by adding this source code alone.

The database independently calculates totals, assigns numbers transactionally, protects issued snapshots, prevents overpayments/history edits, rejects stale saves, and deduplicates retries. Admins control bank/business settings and the catalogue. Cloud saves update the UI only after database confirmation. Existing device records remain untouched until an admin explicitly imports them into an empty cloud workspace.

## Data and service limits

The initial workspace contains explicitly fictional demo customers and documents. **Settings → Start with an empty workspace** replaces those records after confirmation. Export a backup before replacing a workspace.

Saved customers, documents, payments and business settings live in this browser's `localStorage`. In-progress forms use `sessionStorage`. Browser origins and devices have separate workspaces; clearing storage removes local records. GitHub hosts the website code and assets. When Supabase is configured, saved records live in that shared database; otherwise they stay in browser storage. PDF document content is processed on the device, and the logo is loaded from the same site.

Without Supabase configuration, the app remains device-local. With Supabase configured and the migration applied, staff sign-in, shared records, transactional numbering and save/import audit entries are enabled. External email delivery for quotations/invoices remains unconnected. The Send Email sheet explains this and offers a PDF download. It never reports an email as sent.

GitHub Pages has no application server. Supabase provides the authenticated database/RPC backend for shared saving and staff access; quotation/invoice email delivery still needs a separate service. They cannot be enabled by adding secrets to the frontend; never put database credentials or email API keys into browser code.

## PDF reference and business facts

The supplied `JP-glass-invoice -template.pdf` contains one A4 invoice page. The current JP Glass Balustrades logo is supplied separately and stored in `assets/jpglass-logo.png` and `public/jpglass-logo.png`. The templates reproduce the reference invoice's Helvetica typography, cyan rule, information grid, navy table heading, pale-blue stripes, highlighted total, notes box and footer. No separate quotation reference was supplied, so the quotation uses that design with quotation headings and an optional validity date.

Defaults in `src/pdf/business-settings.ts` come exclusively from the reference: registered/footer names, Jun, phone, GST number, ASB account details and the thank-you message. Missing email, address, legal terms, deadlines and deposit policies are not invented. Add them in Settings when provided. Saved documents retain their business/customer snapshots.

The reference numbers do not reconcile: 9 × $440 is $3,960, while its printed subtotal is $4,000 and line amount is $4,600. Sample exports preserve the design and calculate consistent numbers: $3,960 + $594 GST = $4,554. They are not reissues of invoice 1151.

All money and fixed discounts use integer NZD cents. Quantities are decimal strings. Calculation order: rounded quantity × unit rate, item discount, sum, document discount, GST and final total. Rounding is decimal half-up. Inclusive GST is extracted from the discounted total; exempt GST is zero. Saved-total mismatches, excessive discounts and invalid values stop export.

A4 pages repeat the header/table heading; item rows and totals stay intact. Notes and terms can continue across pages. Oversized header content or a line too tall for one page is rejected with an actionable error. The original Helvetica font covers the reference's Latin text; other scripts need a suitable embedded font and matching metrics.

## Structure and checks

- `src/app`: static route entry points, root layout and styles.
- `src/components`: shared UI, document/customer screens and lazy-loaded PDF preview.
- `src/lib`: typed workspace models, validation, calculations integration and base-path/link helpers.
- `src/pdf/browser.tsx`: browser PDF entry point using the shared reference templates.
- `src/pdf/render.tsx`: retained Node utility for local sample generation.
- `src/pdf/measure.ts`: portable Helvetica metrics shared by browser and Node rendering.
- `.github/workflows/pages.yml`: pinned GitHub Actions build and publishing workflow.

```sh
npm run typecheck
npm test
npm run build
npm run pdf:samples
```

Automated tests cover financial calculations, validation, document states, catalogue/colour persistence, static record links, font measurement parity, PDF entry points and real PostgreSQL migration/security rules (using PGlite). Samples are written to ignored `output/pdf/`. The GitHub Pages export was tested with a plain static server under the repository subpath. Viewport tests do not replace physical iOS and Android device testing.

`public/pdf.worker.min.mjs` matches the locked `pdfjs-dist` dependency and must be copied from that package again when upgrading it. `scripts/generate-font-metrics.mjs` regenerates the portable standard-font metrics from PDFKit. PDFKit is pinned to the React PDF dependency's version so its standard-font registry is shared in browser bundles.

The supplied live project responds to public authentication requests, and its JP Glass load function rejects anonymous callers as expected. Staff sign-in and live save/read operations still require verification with an enrolled account. Local PostgreSQL tests validate migration, permissions and transaction rules independently.
