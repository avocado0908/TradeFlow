# Original full-stack architecture

The original full-stack application uses Supabase Auth and PostgreSQL to share records among enrolled staff. It stores customer, invoice, quotation and payment records in workspace-scoped tables. Row Level Security and authenticated RPCs enforce membership and role permissions. Administrators manage business details, the catalogue and initial workspace imports.

The PostgreSQL save transaction protects issued snapshots, validates financial values and assigns document numbers. Workspace revisions detect stale saves, and request IDs support safe retries. Payment corrections and document deletion preserve audit history. Existing migrations also cover optional customer names and the installation calendar.

This repository carries anonymised schema and migration fixtures under `supabase/migrations/` for PGlite regression tests. The tests exercise the schema locally and mock legacy adapter calls. GitHub Pages serves only the portfolio build and requires no Supabase project or credentials.
