# Verification record

## Original local UI checks

The mobile workflow was exercised from customer selection → item/discount entry → draft save → PDF preview/download. A test invoice with 2 × $1,200, a 10% item discount, a 5% document discount and 15% GST produced net $2,052.00, GST $307.80 and total $2,359.80. A $500 recorded payment produced a $1,859.80 balance. Quotation conversion preserved its original and created a linked draft. Customer creation and mobile sheets were exercised.

Responsive layouts were checked at 320px, 375px and 390px widths, and the desktop dashboard at 1440px. Mobile inputs use 16px type and 48px minimum heights.

## GitHub Pages adaptation

The application now exports only static pages. Its production build was tested with `NEXT_PUBLIC_BASE_PATH=/jpglass-management-system`, served by Python's plain static file server under that exact repository subpath. The app root renders the dashboard. Document/customer links use static query-based routes so direct reloads work without server routing.

The original automated tests cover calculations, tax modes, monetary/form validation, document states, static ID links, portable Helvetica measurement against PDFKit, and both PDF generation entry points. Browser PDF generation validates its data locally and uses the same original reference design as the Node sample generator. There is no server API and no document upload.

GitHub Pages activation depends on the repository's Settings → Pages → Source being set to GitHub Actions. Local static build verification does not by itself verify a live GitHub Pages deployment. Shared data, staff authentication, external email delivery and physical iOS/Android devices are not claimed as verified.

## Supabase preparation

The current suite passes 35 tests, including migration execution against PostgreSQL through PGlite. Database checks cover anonymous/unenrolled access, direct-write denial, administrator restrictions, revision conflicts, numbering and calculations, immutable issued snapshots, append-only payments, overpayments, idempotent retries, quotation conversion and reset/import restrictions. TypeScript checking passes.

These checks do not verify a hosted Supabase project, live authentication, email delivery or cross-device persistence. Complete the live checklist in [SUPABASE_SETUP.md](SUPABASE_SETUP.md) after provisioning and deploying the public connection configuration.
