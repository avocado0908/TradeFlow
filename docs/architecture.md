# GitHub Pages architecture

The application is a Next.js static export (`output: 'export'`, trailing-slash routes and unoptimized local images). GitHub Actions builds it and publishes `out/` with GitHub Pages. `NEXT_PUBLIC_BASE_PATH` is a public build-time path, not a credential; the Pages configuration supplies it.

- The dashboard renders at the root and `/dashboard/`.
- Lists, editors, customer screens and settings are prebuilt static pages.
- Arbitrary local record IDs use query routes (`/invoices/view/?id=...`, `/invoices/edit/?id=...`, quotation equivalents and `/customers/view/?id=...`). No server can resolve local IDs on GitHub Pages.
- Next.js links/router handle the repository base path. `src/lib/paths.ts` supplies asset and record paths, and Next's local-font pipeline prefixes font assets correctly.
- `WorkspaceProvider` holds browser-local customer, document, business-setting and payment records. Saved documents carry immutable business/customer/item/terms snapshots; draft edits replace that draft's snapshot.
- Financial calculations use decimal arithmetic and integer cents. Zod validates form and PDF inputs on the device. Browser validation is not a substitute for future backend authorization.
- PDF generation is lazy-loaded into the browser, uses the original shared React PDF invoice/quotation templates, and loads the logo from the same origin. No PDF API route exists.
- Portable Helvetica width/kerning data replaces Node PDFKit measurement in browser code. Tests check parity against the reference standard font. The Node PDF generator remains available for local sample scripts.
- PDF.js renders pages to canvas for mobile preview and loads its worker from the same base path.

This website has no shared database, staff login or email service. GitHub stores the source and static build, not the workspace records. There are no server credentials in the frontend.

## Optional future backend

If shared business operations are needed, connect a separate authenticated service for users, customers, quotations/items, invoices/items, payments, business settings, transactional numbering, email logs and audit logs. Use integer cents/decimal quantities, immutable issued snapshots, transactions, indexed foreign keys and unique document numbers/idempotency keys. Staff/admin access must be verified by that service on every operation.

Do not expose Neon/PostgreSQL or Resend credentials in this static application. Email should be sent by the backend with authorization, verified sender identity, persisted send state and idempotency. A future backend must also make document calculations and payment validation authoritative.
