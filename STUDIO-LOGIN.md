# Studio phone access

This is for /admin and its APIs. Both listed people have full Studio privileges. It grants no Cloudflare, Square or GitHub membership. The door PIN and payment webhook are unchanged. In sandbox the same sign-in also unlocks the private preview. Start at /admin.

## Set up a private test first

1. Use a dedicated Auth0 Regular Web Application with Universal Login, Authorization Code, client_secret_post and RS256. Allow only the exact staging HTTPS origin followed by /auth/callback as the callback URL. Disable other connections for this app. Use a separate application and credentials for production, with only https://pilatessocialhtx.com/auth/callback.
2. Configure Auth0 Passwordless SMS with a sending provider. Restrict sending to the US, set provider spending and attempt limits, and enable abuse protection. Pre-create only the two authorized SMS users and disable signups. Do not manually mark numbers verified. Confirm each person controls their device. Do not enable a free-form public enrollment path.
3. Deploy and attach this Post Login Action to the dedicated tenant's Login flow. If sharing a tenant, first scope it to the correct app by client ID.

```js
exports.onExecutePostLogin = async (event, api) => {
  if (event.connection.strategy === 'sms' && event.user.phone_verified === true) {
    api.idToken.setCustomClaim('https://pilatessocialhtx.com/verified_phone', event.user.phone_number)
  }
}
```

4. In the staging Worker's Variables and Secrets, add the following as secrets. Use the Auth0 tenant hostname only, without protocol or slash. Use US E.164 numbers including +1. Never include these values in Git, logs or a PR.

- SANDBOX_STUDIO_AUTH0_DOMAIN
- SANDBOX_STUDIO_AUTH0_CLIENT_ID
- SANDBOX_STUDIO_AUTH0_CLIENT_SECRET
- SANDBOX_STUDIO_AILEEN_PHONE
- SANDBOX_STUDIO_JASON_PHONE
- SANDBOX_STUDIO_AUTH_MODE (set last to dual)

5. In separate private windows, visit /admin and sign in by text. Verify both phones independently, wrong code, denied unlisted number, sign-out, and reloading after sign-out. Confirm a fresh code is required at the next login. In dual mode the existing Basic password still works at /admin?password=1. Use a fresh browser without saved Basic credentials when testing sign-out.
6. After verification set the mode to phone to disable Basic. Keep OWNER_PASSWORD configured for existing readiness checks. If configuration is incomplete phone mode denies access. Removing the mode restores the original password behavior. Never enable phone mode until the owner has a tested recovery path via Cloudflare.
7. Repeat on production only after approval, removing the SANDBOX_ prefix from each name. Keep all payment settings independent.

## Access and recovery

Each person has one active session for up to eight hours. New sign-in replaces their prior session. Sign out revokes the server record. D1 stores only a keyed session digest and expiration per person. No schema migration is needed. To revoke access change the affected phone secret and disable that SMS identity in Auth0. For a lost or reassigned phone do this immediately. Rotate the application secret to invalidate all sessions before re-enabling a previously disabled configuration. SMS is vulnerable to number takeover. Protect the provider and Cloudflare accounts with separate strong MFA.
