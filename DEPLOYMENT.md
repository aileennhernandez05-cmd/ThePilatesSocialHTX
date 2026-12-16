# Publishing The Pilates Social HTX

Automatic deployment is pending owner approval and a staging test. A GitHub push alone does not prove a release is live. The prelaunch and domain behavior is now part of the Worker. Do not apply an external patch.

| Branch | Existing Cloudflare target | Config template | Schedule |
| --- | --- | --- | --- |
| staging | Private staging Worker and its sandbox D1 | wrangler.staging.jsonc | Every five minutes |
| main | pshtx-prod and its production D1 | wrangler.production.jsonc | None |

Do not deploy other branches. Never deploy the root wrangler.jsonc or run the provisioning script on these Workers. Keep custom domains and DNS managed in Cloudflare. Production now uses live mode at the apex only, with www redirecting to it. Vendor bookings and applications remain closed. The template omits the ticket switch. Keep it unset until the staging gate passes.

## Prepare each build

Use Node 24. In the build settings for each Worker set PSHTX_WORKER_URL to its existing HTTPS workers.dev origin without a trailing slash and PSHTX_D1_ID to the UUID of its existing DB binding. These are build inputs. Keep them outside the public repository. The generator checks their combined SHA-256 against the reviewed pair and rejects the wrong branch when branch metadata is available. A target change requires a new review.

Keep runtime secrets in the respective Workers. Follow OPERATIONS.md for production secret names and provider checks. Store the final sales switch as a Worker secret so redeploys preserve its value. Confirm it is absent before the first live-mode deploy. Keep SANDBOX_OWNER_PASSWORD, SANDBOX_CHECKIN_PIN and the sandbox payment and mail secrets on staging only. See README.md for the sandbox variable names. Compare the private runtime settings with the rendered config before a manual deploy, especially plain variables. Do not print secrets in logs.

## Connect after approval

Aileen approves the connection. Jason grants the Cloudflare GitHub app access only to this repository. Use the existing staging Worker first. Select staging as its only build branch and disable other branch builds. Keep production disconnected until the test below passes. Limit write access and review changes to deployment scripts and dependencies before enabling automatic builds.

Use this staging build command.

```sh
npm ci && npm run verify && node scripts/release-config.mjs staging
```

Use this staging deploy command in the same workspace.

```sh
npx wrangler deploy --config .release-staging.json --tag "$(git rev-parse --short=7 HEAD)" --message "GitHub staging $(git rev-parse HEAD)"
```

Test a harmless staging-only change and revert it. Verify both GitHub checks and active Cloudflare versions. Confirm a signed-out request receives 401, the owner can open Studio and the sandbox database is unchanged. Confirm two successive builds cannot replace a newer version with an older one. If ordering fails, leave production disconnected until serialized releases are in place.

For the existing production Worker select main only. Use these separate build and deploy commands after approval.

```sh
npm ci && npm run verify && node scripts/release-config.mjs production
```

```sh
npx wrangler deploy --config .release-production.json --tag "$(git rev-parse --short=7 HEAD)" --message "GitHub main $(git rev-parse HEAD)"
```

For a local rehearsal, run the build command with private inputs then add --dry-run to the deploy command. The generated .release files are ignored by Git. Never run migrations in the build. Back up D1, review any migration separately with the owner and apply it before shipping dependent code.

## Verify and recover

Record the previous version before each release. Match the new version message to the Git SHA. Check the apex homepage, www redirect, event pages, ticket status, media, robots.txt and sitemap.xml. Check that workers.dev is disabled, admin requires authentication and the public ticket endpoint returns closed until activation. After activation verify /api/ticket-event returns live mode, one session and the expected price and fee. Production /api/sold returns soldOut only. Never disclose the private capacity. Test on a real iPhone before declaring Safari playback verified. Do not submit forms or payments for a production smoke test.

If the build fails, check the branch, build inputs, Worker name, DB binding and first failed test. Do not replace a missing value with a placeholder. If a published version fails, pause further builds and use the affected Worker's Deployments tab to roll back to the recorded healthy version. Confirm checkout stays closed during recovery. Preserve signed webhook handling for any existing orders. Rollback does not restore D1. Revert the faulty commit before resuming builds.
