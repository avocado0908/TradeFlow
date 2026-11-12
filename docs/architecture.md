# GitHub Pages architecture

The application is a Next.js static export (`output: 'export'`, trailing-slash routes and unoptimized local images). GitHub Actions builds it and publishes `out/` with GitHub Pages. `NEXT_PUBLIC_BASE_PATH` is a public build-time path, not a credential; the Pages configuration supplies it.

- The dashboard renders at the root and `/dashboard/`.
- Lists, editors, customer screens and settings are prebuilt static pages.
- Arbitrary local record IDs use query routes (`/invoices/view/?id=...`, `/invoices/edit/?id=...`, quotation equivalents and `/customers/view/?id=...`). No server can resolve local IDs on GitHub Pages.
- Next.js links/router handle the repository base path. `src/lib/paths.ts` supplies asset and record paths, and Next's local-font pipeline prefixes font assets correctly.
- `WorkspaceProvider` uses browser-local records by default, or authenticated Supabase storage when the public connection variables are configured. Saved documents carry immutable business/customer/item/terms snapshots; draft edits replace that draft's snapshot.
- Financial calculations use decimal arithmetic and integer cents. Zod validates form and PDF inputs on the device. In cloud mode, PostgreSQL independently validates calculations, staff membership and permitted changes.
- PDF generation is lazy-loaded into the browser, uses the original shared React PDF invoice/quotation templates, and loads the logo from the same origin. No PDF API route exists.
- Portable Helvetica width/kerning data replaces Node PDFKit measurement in browser code. Tests check parity against the reference standard font. The Node PDF generator remains available for local sample scripts.
- PDF.js renders pages to canvas for mobile preview and loads its worker from the same base path.

GitHub stores source and static builds. Browser-local records stay on the device; configured cloud records live in Supabase PostgreSQL. There are no privileged server credentials in the frontend.

## Supabase cloud storage

See [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for provisioning, administrator enrollment, GitHub Actions configuration and explicit local-data import.

Supabase Auth supplies the staff session. Membership is checked in PostgreSQL on each request. Separate customer, quotation, invoice and payment tables preserve business/document snapshots. Browser roles cannot write these tables directly; authenticated RPC transactions validate changes, compute financial totals and allocate document numbers. Row Level Security restricts reads to enrolled active staff.

Each save locks the workspace and checks its revision to reject stale updates. Request IDs make transport retries idempotent. Issued snapshots and posted payments cannot be edited through a replacement workspace. Admins alone manage business settings and the catalogue. Only confirmed database results update the UI; failed cloud saves retain input and never fall back to local storage.

The first adapter loads the complete small-business workspace. Larger datasets need paginated reads and per-entity mutations. Email delivery and multi-business tenant administration are not implemented. The configured live project responds and denies anonymous access to the load function. Enrolled staff sign-in and live save/read operations remain unverified.
