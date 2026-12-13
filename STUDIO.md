# The Pilates Social HTX | Owner studio
Review build only. Aileen owns the Cloudflare account. No real credentials or customer data are included. The standalone preview contains invented data and resets on reload. Never upload that preview as the admin page.

## Review on the existing private staging Worker after owner approval
Preserve the existing private configuration, Worker name, D1 binding and secrets. Do not deploy the template wrangler.jsonc or provision another Worker. This is a source package, not a production deployment. No new migration is needed on the existing two-migration database. Run npm ci and npm run verify. The runtime test intercepts Square and uses temporary D1 data.

Updated files are lib/admin.mjs, lib/core.mjs, worker.mjs, public/studio.js, public/studio.css, test/overview.test.mjs, scripts/runtime.mjs and public/december/social.mp4 (smaller copy).
The owner sign-in protects /admin and /api/admin/*. Do not give the owner password to door staff. Use the private /admin address only after deploying this update to staging.

## Dashboard
Overview uses only this Worker's records. Refresh using the circular arrow. Sales and attendance cover the featured event. Gross sales count paid orders including fees and exclude orders in review or refunded. Reserved seats include unexpired holds and reserved review orders. Review count and Orders cover all events. The Square order check can reconcile an order, including ticket fulfillment. It is distinct from the read-only Sandbox connection test.
 
Open Events → Checkout setup and choose Test Square connection after entering the Sandbox token and location in Cloudflare. Only the owner can run this read-only Sandbox request. It verifies an active USD location, never reports credentials and cannot run against production. Saved settings are not proof of working checkout. Validate a fictional Sandbox purchase, webhook, confirmation, scan, and refund separately. Keep email disabled unless authorized for the owner's test inbox. Keep February terms pending. Leave live payments, domain, DNS, legacy orders and vendor links untouched.

## Vendor reservations
Open /vendors for the vendor entry page or use the link on /links. Existing /vendor and /vendor.html paths also work. The booking link requires an owner-approved pop-up application and a dated upcoming featured event. Website-only applicants cannot book. In Studio select Vendors, approve a pop-up application, then choose Approved, View, Create booking link and Copy private link. Deliver the link privately to the intended vendor only. Unused links can be revoked or replaced. Only a digest is saved. A replacement invalidates the preceding link. A completed booking stays on the approved application.

Each invitation offers one spot. The host manages the number of invitations and checks availability manually. No vendor fee, Square payment, guest ticket or automatic message is generated. A booking does not prove payment. The private address is never included. Date, title, venue or featured-event changes invalidate unconfirmed links while details differ. Revoke stale offers. Already booked details are a snapshot. Follow up separately for any changes or cancellations.

The protected staging site is for the owner to test. Never send vendors a staging password. Keep the live Netlify links untouched. This build requires no additional database migration. Do not deploy the standalone sample HTML.

## Finding the dashboard
On mobile open Menu and select Owner dashboard above Home. Desktop has a lock on the left of the header. The footer has the same Owner dashboard link. The protected path is /admin. Username owner and the existing private owner password are required. Do not share the owner password.
