# TradeFlow · Portfolio Demo

TradeFlow is a mobile-first business management application designed to streamline quotation creation, invoicing, payment tracking, customer management, and installation scheduling for a New Zealand glass installation business.

This interactive edition opens directly on the dashboard. Try the workflows with fictional records. Changes are saved in your browser.

## Try these workflows

- **Quotation to invoice.** Open an accepted quotation and convert it to a linked invoice draft. Edit the draft, preview its PDF, then mark it issued. Each quotation can have one linked invoice.
- **Invoice to payment.** Record part of an invoice balance, pay the remainder, then undo a receipt from payment history. The dashboard and invoice balance update from the records.
- **Invoice to installation.** Set or change the booking date and optional New Zealand local time. Open the associated invoice from the calendar.
- **Customer and catalogue management.** Add or edit a customer, start a document from their profile, and configure reusable service pricing and separate fittings. Issued documents keep their customer, item and business snapshots.
- **Browser experience.** Use list search and status filters, switch between English and Simplified Chinese, or try the mobile navigation and dark mode. Preview and download invoice and quotation PDFs marked **DEMO - NOT FOR PAYMENT**.

The seed includes 10 customers, 12 quotations, 15 invoices, 10 receipts, 8 bookings and 15 catalogue entries. Dates are relative to the New Zealand date on first use or reset. **Settings → Reset Demo Data** restores the sample records and clears document drafts while keeping presentation preferences. You can also start with an empty workspace or download a JSON backup.

## Screenshots

![Desktop dashboard with fictional metrics and onboarding](docs/screenshots/dashboard-desktop.png)

[View the mobile dashboard](docs/screenshots/dashboard-mobile.png).

## Technology and architecture

Next.js App Router, React, TypeScript, React Hook Form, Zod, Tailwind CSS, Decimal.js, React PDF and PDF.js.

```mermaid
flowchart LR
    A[GitHub Repository] --> B[GitHub Actions]
    B --> C[GitHub Pages]
    C --> D[Next.js Application]
    D --> E[Browser Local Storage]
```

The workflow checks types, runs tests, builds the static site and deploys `out/`. Shared route templates use query parameters such as `/invoices/view/?id=invoice-1` so direct navigation and refresh work on static hosting. [Architecture details](docs/architecture.md)

- **Browser persistence** uses `jpglass-portfolio-demo-v1` for the validated workspace and separate namespaced keys for language, theme and welcome dismissal. Session storage recovers temporary forms. Initialisation happens after hydration.
- **Financial calculations** use integer NZD cents and Decimal.js half-up rounding for quantity, discounts and GST. The library supports GST-exclusive, inclusive and exempt pricing.
- **Original full-stack application** uses Supabase Auth, PostgreSQL, enrolled staff, shared workspaces and transactional RPCs for validation, revision checks and numbering. This edition retains sanitised migrations and a mocked repository adapter for tests. [Original backend overview](docs/SUPABASE_SETUP.md)

## Local development

Use Node.js 24.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

```sh
npm run typecheck
npm test
npm run build
```

To reproduce a project-subpath deployment, build with `NEXT_PUBLIC_BASE_PATH=/tradeflow-portfolio-demo npm run build`. Mount the resulting `out/` at that path in a local static server. A root build needs no environment configuration. `npm run pdf:samples` writes fictional example PDFs to `output/pdf/`.

## Deploy to GitHub Pages

1. Create a **new public repository** and initialise it with a README so it has a `main` branch. Use a fresh repository because the original history contains production details. A fork, a new remote for the old checkout, and a revert all retain that history.
2. In the new repository, open **Settings → Pages**. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Clone the new repository and copy the files from inside the sanitised ZIP's top-level folder into that clone, including the hidden `.github` directory and `public/.nojekyll`. Commit and push the files to `main`.
4. In **Actions**, open **Deploy TradeFlow Portfolio Demo**. Its build runs the checks and uploads the Next.js `out/` export, then its deploy job publishes the artifact. If you pushed before choosing the Pages source, use **Run workflow** from `main` after saving the setting.
5. Open the URL shown by the deploy job and refresh a query-string document route to verify the deployed project path. Add the verified URL to the README.

If **Read GitHub Pages configuration** fails with **Get Pages site failed**, check the Pages source first. The automatic **pages build and deployment** workflow uses Jekyll when Pages publishes from a branch. Look for a successful **Deploy TradeFlow Portfolio Demo** run to verify the Next.js app.

GitHub Pages supplies the base path. The workflow supplies the new repository URL for the About section and uses GitHub's Pages permissions for deployment. [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Privacy and limitations

Each browser profile and origin has an independent workspace. Clearing browser storage removes records. If storage is unavailable, records are temporary and the UI displays a warning. An unreadable snapshot is preserved until a confirmed reset. The demo uses fictional contact details and simulated receivables. PDF generation, search and financial logic run on the device. There is no live email delivery or payment processing. Use fictional details when trying forms.

Issued document protection is enforced by the client business rules. Standard PDF fonts cover Latin text. The interface supports Simplified Chinese, while documents retain the text of the records entered. A future release could add embedded CJK PDF fonts, backup import and expanded automated browser coverage.

For a portfolio walkthrough, link directly to the live dashboard and show a quotation-to-invoice conversion, partial payment and calendar change. Pair desktop and mobile screenshots with a short explanation of the shared financial logic and the browser-only deployment.
# TradeFlow
