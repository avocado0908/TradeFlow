# Create and connect the JP Glass Supabase project

The website stays on GitHub Pages. Supabase provides shared PostgreSQL records and staff authentication. No database password or privileged API key belongs in the website.

## 1. Create your project

1. Sign in at https://supabase.com/dashboard.
2. Choose **New project** and select an organisation. You can create a Free organisation for setup/testing.
3. Name the project **JP Glass Manager**.
4. Generate a strong database password and keep it in your password manager. The website does not need this password.
5. Choose a region near Auckland, for example Sydney if offered, and create the project.
6. Wait for provisioning to complete.

## 2. Create the database tables and rules

In the Supabase project, open **SQL Editor → New query**.

Copy the complete contents of:

`supabase/migrations/202611110001_shared_workspace.sql`

Run it once in your new project. It creates:

- `jp_customers`
- `jp_quotations`
- `jp_invoices`
- `jp_payments`
- `jp_workspaces` for business settings, catalogue, numbering and revision control
- `jp_staff` for authorised staff/admin membership
- `jp_audit_logs` for save/import audit entries

The private schema holds internal calculation/idempotency helpers. Do not expose that schema in the Data API. Leave `public` exposed; the browser uses the two explicitly granted RPC functions. Table writes are denied to browser roles, and reads require active staff membership through Row Level Security.

This initial migration is intended for a fresh project. If you have already run it, do not paste it again; use a new migration for later changes.

## 3. Create your administrator account

Open **Authentication → Users → Add user → Create new user** (the exact menu label may vary). Use your own email and a password you choose; mark the account confirmed if the dashboard offers that option. The app supports email/password sign-in and optional email sign-in links.

Copy the user's **UID**. In SQL Editor run this query, replacing `PASTE_YOUR_USER_UID` with that UUID:

```sql
insert into public.jp_staff (user_id, workspace_id, role, active)
values (
  'PASTE_YOUR_USER_UID'::uuid,
  '00000000-0000-0000-0000-000000000001'::uuid,
  'admin',
  true
);
```

For additional staff, create their Auth user and insert a membership using their UID and role `'staff'`. Staff can manage customers/documents/payments; only admins can edit business/bank details and the catalogue. The app does not allow public self-enrolment or assign roles from user-editable metadata. You can turn off public sign-ups in Authentication settings as well.

## 4. Configure sign-in URLs

In **Authentication → URL Configuration** set the Site URL to:

```text
https://avocado0908.github.io/jpglass-management-system/
```

Add that exact URL to allowed Redirect URLs. For local development, also add:

```text
http://127.0.0.1:3000/
```

Use your actual site URL if you have a custom domain. Keep the default email template's confirmation link unless you deliberately implement a different authentication flow. Supabase's default email sender has delivery restrictions/rate limits; configure SMTP for routine staff email-link use. Password sign-in works with the confirmed accounts created above and does not depend on a sign-in email being delivered.

## 5. Find the public website connection values

Open the project's **Connect** dialog for the project URL, and **Settings → API Keys** for its **publishable key** (`sb_publishable_...`). A legacy `anon` key is supported, but a publishable key is preferred.

The website uses ONLY:

- `NEXT_PUBLIC_SUPABASE_URL`, for example `https://YOUR_PROJECT_REF.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, starting with `sb_publishable_`

Never use the database connection string/password, a `service_role` key, or a key beginning `sb_secret_`. The build rejects privileged key types rather than including them in public JavaScript.

## 6. Connect GitHub Pages

Open the GitHub repository:

**Settings → Secrets and variables → Actions → Variables → New repository variable**

The workflow currently defaults to the supplied JP Glass project URL and public publishable key. These values are intended for the public browser application. To override that project later, create the two variables above with the exact names. These are public application connection values. Access to actual records is controlled by Supabase Auth, enrolled staff membership and database policies.

Then open:

**Actions → Deploy JP Glass Manager to GitHub Pages → Run workflow**

The workflow builds the public configuration into the static website. Confirm **Settings → Pages → Source** is **GitHub Actions**. After the build/deploy is green, refresh the site and sign in with your staff account. The header should say **Supabase**; Settings shows **Shared Supabase database** and your email/role.

For local development, if both values are absent, the app intentionally keeps device-local mode. GitHub Pages uses the configured workflow defaults unless repository variables override them. If only one value is present, the build fails with a configuration error; it does not silently switch data destinations.

For development, copy `.env.example` to `.env.local`, enter the public values, and restart `npm run dev`. Keep `.env.local` out of Git.

## 7. Move existing browser data deliberately

Export a device workspace backup before migrating. Sign in as an admin on the SAME website origin/browser that holds the old local records. In **Settings**, use **Import this device's records** while the cloud workspace is empty.

The confirmation explains that all local customers, documents, payments, settings and catalogue entries are copied, including demo records if still present. The database import is transactional and only available to an admin with an empty cloud workspace. Original document numbers/snapshots are preserved, counters advance, and the old browser copy is kept. Nothing is imported automatically.

If local data was created on `127.0.0.1`, it will not appear in the GitHub Pages browser storage. Export it there first. The current importer reads the device's existing workspace key; importing a downloaded JSON file is not part of this change.

## 8. Verify shared saving

1. Add a customer and save a draft quotation.
2. Open Supabase Table Editor and confirm rows in `jp_customers` and `jp_quotations`.
3. Sign in on another device, refresh shared records and confirm the same records appear.
4. Accept a quotation and convert it to a draft invoice; the original quotation stays intact.
5. Issue the invoice and record a payment; confirm `jp_payments` and the balance update.
6. Sign out. An unauthenticated or un-enrolled account must not see business records.

Cloud saves are acknowledged only after the RPC commits. Offline/failed saves show an error and retain form input; they do not silently fall back to browser storage. Refreshing after another device saved loads the latest state and prevents lost updates. Unsaved form edits remain local, and records refresh on window focus or through the Supabase refresh button.

## Backups and operating limits

Set an independent backup/export routine. Free-plan recovery options differ from paid backups; do not treat browser cache or GitHub source control as a database backup. Saved records are stored in distinct PostgreSQL tables, while line items/customer/business details are JSON snapshots for document fidelity.

This first cloud adapter uses one locked, revision-checked workspace transaction per save. It fits a small staff workspace and rejects stale writes. Large historical datasets should move to paginated reads and per-entity RPC mutations instead of loading the whole workspace. It does not implement email delivery or a multi-business tenant-management interface.

## Correct a payment recorded by mistake

Apply the entire [`202611130001_undo_invoice_payments.sql`](../supabase/migrations/202611130001_undo_invoice_payments.sql)
in Supabase SQL Editor after the original migration, or use `supabase db push`. Re-running this updated file is safe, including if an earlier correction migration was applied.

On a paid invoice choose **Undo last payment**, or open **Payment history → Undo payment** for a specific receipt.
After confirmation, that payment's amount becomes **$0.00**. Its original amount, date, reference and undo timestamp remain in the payment history.
Other valid payments are unchanged. The invoice updates to Sent, Partially paid, or Overdue according to its remaining balance and due date.
This is a bookkeeping correction, not a bank refund, and does not email the customer.

The database allows only a one-way change from the original positive amount to zero, with matching original-amount metadata.
Existing zeroed records cannot be restored, removed or rewritten. A new payment can be recorded when money is received correctly.
Legacy reversal records remain supported. New undo operations do not add a second payment.

### Database update message

The original database function rejects changes to recorded payment amounts. The website cannot override that rule.
Run the **entire updated migration** in **Supabase → SQL Editor → New query**, then refresh the app and retry.
The app checks database support before submitting a correction, so no unsupported payment changes are saved.
Device-local workspaces do not need a database migration.

## Delete a draft quotation

Apply [`202611130002_delete_draft_quotations.sql`](../supabase/migrations/202611130002_delete_draft_quotations.sql)
in Supabase SQL Editor after the original shared-workspace migration, or apply pending migrations with `supabase db push`.
This migration is independent of payment corrections and can be re-run.

Open a draft quotation and choose **Delete draft quotation** from its actions or mobile **More** menu, then confirm.
Deletion is permanent; customer records and invoice/quotation number counters are preserved. Issued, accepted, rejected,
cancelled and invoice-linked quotations cannot be deleted. Staff authentication, a workspace revision check and an audit entry
protect the operation. Device-local workspaces do not require a database migration.

## Delete a draft invoice

Apply [`202611130003_delete_draft_invoices.sql`](../supabase/migrations/202611130003_delete_draft_invoices.sql)
in Supabase SQL Editor after the original shared-workspace migration, or apply pending migrations with `supabase db push`.
This migration can be re-run and does not depend on the payment-correction or quotation-deletion migration.

Open a draft invoice, choose **Delete draft invoice** from its actions or mobile **More** menu, and confirm permanent deletion.
Issued invoices and any invoice with payment history are protected. The original quotation (if converted), customer records and
number counters are preserved. A revision check prevents stale screens from deleting invoices that another staff member has issued.
Device-local workspaces do not require this database migration.

## Optional customer names

Apply [`202611130004_optional_customer_names.sql`](../supabase/migrations/202611130004_optional_customer_names.sql)
in Supabase SQL Editor after your other pending migrations, or apply pending migrations with `supabase db push`.
This allows blank customer names in customer records, quotations and invoices while preserving the 100-character limit.
It updates the installed save function without replacing its payment or permission safeguards and can be re-run.
Installation / site addresses remain required when editing quotations and invoices. PDFs leave missing customer details blank.

## Accept a cancelled quotation

Apply [`202611140001_accept_cancelled_quotations.sql`](../supabase/migrations/202611140001_accept_cancelled_quotations.sql)
in Supabase SQL Editor after pending migrations, or use `supabase db push`.
Open a cancelled quotation and choose **Mark as accepted** from its actions or **More** menu.
The original number, prices, customer/business snapshots and any existing invoice link are preserved.
An accepted quotation can be converted to an invoice; an existing linked invoice is opened rather than duplicated.
Cancelled invoices remain protected from reopening. Device-local workspaces do not need this migration.

## Installation calendar

Apply [`202611140002_installation_calendar.sql`](../supabase/migrations/202611140002_installation_calendar.sql)
after other pending migrations in Supabase SQL Editor, or use `supabase db push`.
The migration adds invoice scheduling columns and updates the installed load/save functions while preserving
their existing payment, status and snapshot rules. It can be run again safely.

Set an optional installation date and time when creating an invoice, on its **Installation schedule** panel,
or in **Send to customer**. Save the schedule before closing the send sheet. Times are New Zealand local time
(Pacific/Auckland); a date without a time is shown as **Time not set**. Schedules can be adjusted on issued
invoices without editing their financial snapshots. Missing schedule fields from older clients preserve
existing bookings; an explicit null removes the booking.

Open **Calendar** (next to **Create** in the mobile bottom navigation) to select a day and view its invoices, customers, sites and current
paid/partially-paid/unpaid status. Draft bookings are labelled as drafts. Cancelled invoices are excluded.
Duplicating an invoice starts without a booking to avoid accidental duplicate installation entries.
