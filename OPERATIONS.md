# Release and recovery

## Boundaries

The existing preview, Aileen’s staging Worker, the future live Worker and the December Netlify installation have distinct data stores. Keep December records in an owner-controlled archive. Never add December sales to the new event’s inventory. The Worker does not read the legacy store. Keep the old Netlify origin, function, status pages and Square callback available for old orders until all old obligations have been reconciled.

Preserve all legacy orders, applications and receipts in their existing systems. Keep December checkouts closed. Reconcile historical transactions privately. Never run legacy migration scripts against D1.

## Ready for staging

The kit ports the Square payment-link request, signed webhook verification, Resend inline PNG delivery, ticket numbering, scanner and conditional-write storage pattern from the supplied code to Workers. No Netlify runtime package or production credential is required. Each registration has its own row in social_records. A versioned calendar stores event settings and capacity claims together so seat races and admin saves use conditional writes. A separate table holds community notes. Duplicate submissions and duplicate draws are idempotent. The original December buyer and vendor data is absent.

- Test both classes, orders of one through four, the final-seat race, a changed fee, customer cancellation, a delayed webhook, duplicate payment callbacks, refund before payment, full and partial refunds, and recovery after an email outage. Compare Square’s paid totals with the dashboard. Check a physical phone on cellular service and in the Instagram browser.
- Check your private address never appears on public screens or guest API responses. Test check-in by QR, already used, unknown, manual, undo and refunded. Ensure the staff device is locked when unattended. The server validates a per-ticket random secret. The printed number by itself is insufficient for scanning.
- Provider callbacks issue tickets even when a customer closes their tab. The receipt polls for 40 seconds. Use Check Square for a known linked order after a missed webhook. A status of review requires a manual decision in Square. Verify every settlement against Square independently before the event. There is no full automatic payment-ledger import or automatic cash refund.
- Holds expire at 30 minutes or sales close, whichever is first. An expired hold does not itself invalidate a hosted payment URL. With EXPIRE_NEW_LINKS enabled the scheduled job checks up to eight expired links every five minutes, skips mismatched orders, reconciles tenders and requests removal only for matching unpaid orders created here. It cannot reach the seven December links. Until cleanup succeeds, a late charge can occur. The system flags it for review without admitting an extra guest. Test that workflow in Sandbox first.
- A full confirmed refund voids the admission codes and releases capacity. A partial refund freezes all codes for that order and holds its seats for review. Resolve such orders with the owner before check-in. Pausing sales stops new links. Review links already sent separately.
- Keep the same event featured during check-in. The event date, venue, class times and duration are locked while seats are held or paid. New prices affect future checkouts. Update the waiver version with revised wording. The current consent design is one checkbox per order, subject to owner approval.

## Production requires a separate approval

1. Aileen retains the Cloudflare account, Porkbun registration, Square application, verified Resend sender and repository. Enable strong account authentication, store recovery codes and keep an encrypted database backup. Before nameserver changes, verify an exact copy of the DNS zone, including Porkbun mail forwarding, SPF, DMARC, Resend DKIM and the send subdomain. Preserve the old site and its certificates. Do not change the registration or point traffic at staging.
2. Use a separate Worker name and a clean production D1 database with both migrations. Disable workers.dev and preview URLs for production. Review Cloudflare Worker custom domains only after the zone is active in Aileen’s account. Keep a rollback record of the original DNS and webhook configuration. Never reuse a staging database, staging password, PIN, token or signing key.
3. Set PSHTX_CONTEXT to live, PSHTX_ORIGIN to https://pilatessocialhtx.com, and SQUARE_ENV to production. Leave PSHTX_LIVE_SALES unset. Provision OWNER_PASSWORD, CHECKIN_PIN, SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID, SQUARE_WEBHOOK_URL, SQUARE_WEBHOOK_SIGNATURE_KEY, RESEND_API_KEY, EMAIL_FROM and EMAIL_REPLY_TO directly in Worker settings. New webhook URL must be https://pilatessocialhtx.com/api/webhook with its matching signature key. Validate the new subscription routing on payment.updated, refund.created and refund.updated. Plan a controlled handover so the old webhook does not attempt to issue new orders or vice versa. Confirm refunds for old payments stay with their original ledger.
4. Verify the new owner login, releases, event terms, receipt, legacy receipt continuity and aggregate totals. Existing private preview or Google Form applications are not copied. Keep their owner-only inbox available. New vendor payments remain off until Aileen approves the terms and the approved-vendor payment path is reviewed.
5. Only with approval, enable PSHTX_LIVE_SALES by setting it to enabled and approve the event in the dashboard. Run an owner-supervised purchase and refund with no public promotion until verification. Review the cleanup option first. Keep credentials out of source, browser code and chat.

## Recovery

Set MAINTENANCE to 1 to block checkout and pause the cleanup job while keeping paid callbacks active. If needed, revert the Worker version while retaining the D1 database. A code rollback does not undo a database write. If returning traffic to Netlify, keep the Cloudflare confirmation endpoint available for outstanding new orders. Never restore the November version that sold ended classes. Keep D1 backups and payment exports in Aileen's private account. A single versioned calendar is sized for the pop-up workload and has a size guard. Plan a per-event archive before a long-running series accumulates a large history. The studio uses an owner password over HTTPS. Close the browser’s private session to clear cached HTTP credentials. Prefer an additional owner-managed access policy before wider use.

## Provider references

- [Cloudflare Worker static assets](https://developers.cloudflare.com/workers/static-assets/binding/)
- [Cloudflare D1 database binding](https://developers.cloudflare.com/d1/worker-api/d1-database/)
- [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [Square payment links](https://developer.squareup.com/reference/square/checkout-api/create-payment-link)
- [Square refund notifications](https://developer.squareup.com/reference/square/refunds-api/webhooks/refund.updated)
- [Square payment link removal](https://developer.squareup.com/reference/square/checkout-api/delete-payment-link)

## Embedded card checkout

The optional card form uses Square Web Payments SDK, CreateOrder and CreatePayment. It replaces the hosted link only when the server flag is enabled. Use one Square app per environment and the correct USD location. The application ID and location ID are browser identifiers. Tokens and signature keys stay server-side.

- Private staging only first. Set SANDBOX_SQUARE_APPLICATION_ID and SANDBOX_SQUARE_EMBEDDED=enabled along with the sandbox access token, location, webhook URL and signature key, Resend key, sender and test inbox. Verify a payment with the real SDK, security challenge, a decline, a double tap, a lost response, callback and QR delivery and full and partial refunds. Confirm the SDK produces a cnon: card token and the settled payment reports source_type CARD. Check iPhone Safari and Instagram. Local mocks do not prove provider success.
- Review the production changes independently. Production uses SQUARE_APPLICATION_ID and SQUARE_EMBEDDED=enabled in addition to the usual live configuration. Keep PSHTX_LIVE_SALES unset until the event, routing and tests pass. The embedded screen supports cards only. Never put card details or payment tokens in logs.
- For an uncertain response, check the original receipt and reconcile its Square order in Studio before any new attempt. An unconfirmed payment cannot issue tickets. For rollback pause sales first, then prepare a separately reviewed configuration change to restore hosted checkout, recheck the integration and obtain approval before reopening.
