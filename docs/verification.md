# Verification record

The tested user story is: a staff member opens the mobile workspace → selects a customer → enters an item and discounts → saves a local draft → previews the server-generated PDF → downloads matching totals.

- Invoice test: 2 × $1,200, 10% item discount, 5% overall discount. Net $2,052.00; GST $307.80; total $2,359.80. The browser-saved document, mobile PDF canvas and downloaded PDF agree. The downloaded file was opened and its extracted text was checked.
- Issuing locks editing. A $500 local test payment produces $1,859.80 outstanding and Partially paid status.
- Accepted quotation QUO-1004 converts to a linked draft invoice with its $2,208.00 total retained and original quotation unchanged.
- Create bottom sheet, existing-customer selection, new-customer creation, item suggestions and item-edit sheets were exercised in the browser.
- Dashboard and editor were visually inspected at 375px and 390px viewport widths, plus the desktop dashboard at 1440px. No horizontal overflow was observed at those tested widths; dashboard and customer flows were also checked at 320px. Mobile form inputs use 16px text and 48px minimum heights.
- PDF generation responds 200 locally with private/no-store headers. Invalid payloads and non-local/cross-origin requests are rejected. Production generation stays disabled pending staff authentication.
- `npm run typecheck`, `npm test` (15 tests), and `npm run build` passed. Original PDF sample generation and rendering remain available.

This verifies a browser-local Phase 1 experience. No shared database, staff identity, external email delivery, physical phone hardware or live deployment was tested or claimed.
