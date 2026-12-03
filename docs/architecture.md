# Portfolio demo architecture

- `src/app` provides static pages and responsive styles. Detail and edit pages resolve query-string IDs after hydration. The build-time base path prefixes Next.js links and bundled assets. `src/lib/paths.ts` handles the same prefix for the PDF.js worker.
- `src/components/workspace-provider.tsx` initialises and updates the local workspace. `src/lib/demo-data.ts` builds fictional samples from the shared catalogue and money model. `src/lib/demo-workspace.ts` validates stored records, allocates numbers and checks conversion links.
- Workspace writes replace only the versioned demo snapshot in localStorage. Tabs refresh from storage events. Browsers with Web Locks serialize writes across tabs. Session drafts use a workspace-specific key and a reset identifier so another tab cannot recover a draft from before reset. Language, theme and welcome state use independent demo keys.
- Forms and persisted document fields use Zod. Shared financial functions operate on integer cents and Decimal.js. Installations live as scheduling metadata on invoices, separate from the financial snapshot.
- `src/pdf/browser.tsx` lazily generates PDFs using the reusable layout and portable Helvetica measurements. PDF.js previews pages using a same-origin worker. The Node renderer supports local samples and tests.
- The authenticated production design is described in [the original backend overview](SUPABASE_SETUP.md). Its database fixtures and mock adapter run in tests.

Visitors need a browser and a static host. All writes and PDF generation run inside the browser.
