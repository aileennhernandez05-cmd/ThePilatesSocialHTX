# The Pilates Social HTX • Aileen’s Cloudflare build

**No production changes are included in setup.** The Worker, static assets, event data, private notes and applications belong in Aileen’s own Cloudflare account. The existing ChatGPT preview is a separate installation. Do not use a contractor’s Cloudflare account or share credentials in chat.

## One website, one owner dashboard

Use the website menu → Owner dashboard, the desktop lock, or the footer. The owner signs in at `/admin`. Tap Ps to return to the overview. Drag the floating pill or tap a tab. Checkout settings live under Events. The View site link returns to the public pages. The dashboard is served by the same Worker as the website and uses its authenticated API and D1 data.

The private staging installation already exists. **Do not run the provisioning command for the existing site.** See [the deployment guide](DEPLOYMENT.md) for the existing Workers. Keep owner-specific configuration, backups and credentials outside version control. No deployment is triggered by this repo.

## Public discovery

The Worker serves the HTML for `/events`, `/events/mats-and-mistletoe`, the home page and `/vendors`. The guide follows the featured calendar without publishing the private address. Keep addresses out of public fields. Only these four URLs belong in the sitemap. Google, Bing and search assistants can read the guide without running JavaScript. No inventory, event dates or ratings are fabricated.

After an approved launch, verify the domain in Google Search Console and Bing Webmaster Tools, submit `/sitemap.xml`, inspect the public URLs and track clicks and ticket conversions. Keep the private staging environment closed. Correct old links in social profiles and ask event hosts for accurate recap links once approved. Recheck the guide each time the event changes.

## Start here

1. Keep this folder in an owner-controlled private repository and a second encrypted backup. Use Node 24 on a trusted computer. Open a terminal in the folder that contains this file.
2. Run `npm ci` and `npm run verify`. The checks use disposable data, a local D1 database and simulated provider responses. They make no payment or email requests to a real service.
3. For a local walkthrough, run `npm start`. Open the loopback URL shown and use the temporary password printed in that terminal with username `owner`. This preview loses its data when stopped. Press Ctrl+C to stop.
## Owner walkthrough

| Open | Try |
|---|---|
| `/#ideas` | Sign a note about the theme, music, food, vendors, class or ticket experience. Public credit is optional. |
| `/admin#ideas` | Draw one sealed note at random. Save, mark used or archive it. A retry uses the same draw key. The history survives a refresh. |
| `/#vendors` and `/admin` | Submit a free application, review the contact and approve or decline it. Decisions stay private. Approval does not charge the vendor, publish their brand or send a message. |
| `/admin#events` | Set the featured event, Houston date, times, capacities, fees, per-order limit, terms and sales window. The private address goes only in the private field. Preview the checkout and check individual linked orders against Square. |
| `/tickets` | See the release screen until an approved event has a valid sales window and the server is configured. |
| `/checkin.html` | Use the staff PIN. Check in by camera or find a guest by name and confirm manually. Use Undo for a mistake. Lock the phone after service. |
| `/links/` | Instagram bio links to tickets, notes, vendors and the event archive. |

Only a consenting writer’s first name, topic and note can be featured. Read the note for identifying details before confirming. The six most recently featured notes appear below the box. Removing or archiving a feature removes it from the public query. Treat previous screenshots as permanent. Nothing is posted automatically to social media.

## Sandbox practices

Use fictional names and addresses. The two sample class times and the $40 plus $1.50 price in the initial owner form come from December. February's date, instructor, venue, capacities, fees, times, waiver, guest consent, refund and transfer terms still need approval. Saving a draft or a featured event alone cannot start sales. Varying the price or total on the client cannot change the server calculation.

Use the Cloudflare Worker’s Settings → Variables and Secrets, or run `npx wrangler secret put NAME --config wrangler.owner.json` once per value. Use these names only on the staging Worker.

| Name | Value to enter privately |
|---|---|
| SANDBOX_OWNER_PASSWORD | Owner-only stage password, set during setup |
| SANDBOX_CHECKIN_PIN | Six digits, separate from the owner password |
| SANDBOX_SQUARE_ACCESS_TOKEN | Dedicated Square Sandbox credential |
| SANDBOX_SQUARE_LOCATION_ID | Sandbox USD location |
| SANDBOX_SQUARE_WEBHOOK_URL | Exact staging HTTPS origin followed by /api/webhook |
| SANDBOX_SQUARE_WEBHOOK_SIGNATURE_KEY | Signature key for that sandbox subscription |
| SANDBOX_RESEND_API_KEY, SANDBOX_EMAIL_FROM, SANDBOX_INBOX | Optional test delivery to a single controlled inbox. Omit all three to suppress mail. |
| SANDBOX_EMAIL_REPLY_TO | Optional test reply address |
| EXPIRE_NEW_LINKS | Optional. Set to enabled only after reviewing and testing the five-minute job described below. |

The script writes SANDBOX_URL, PSHTX_CONTEXT and SANDBOX_ID. Keep the stage and production databases separate. Subscribe the sandbox Square app to payment.updated, refund.created and refund.updated. The webhook alone accepts provider requests without the stage password and verifies the signature over the exact URL and body.

## Before any production switch

Read [OPERATIONS.md](OPERATIONS.md). Finish a real Sandbox purchase, email and refund with the owner. Success in a local simulation does not verify Cloudflare permissions, Square app settings, wallets, mail delivery or camera access.
