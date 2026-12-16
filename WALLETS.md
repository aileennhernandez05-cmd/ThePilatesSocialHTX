# Optional Square wallets

Use the existing app and US location. Confirm the merchant's actual per-transaction rate and any extra costs before enabling each method. Keep card entry available. Never authorize new agreements on behalf of the owner.

1. Open Square Developer Console → app → Sandbox → Apple Pay. Have the owner review the Apple terms. Use the exact verification file supplied by Square. Set its UTF-8 contents verbatim in the staging Worker binding SANDBOX_SQUARE_APPLE_DOMAIN_FILE. This one file is publicly readable. Never put credentials there. Verify the response bytes at /.well-known/apple-developer-merchantid-domain-association before registering the staging hostname with Square. Repeat with the production file and SQUARE_APPLE_DOMAIN_FILE on the apex only when approved.
2. Check Google's merchant requirements and get the owner's agreement to the terms. Set SANDBOX_SQUARE_GOOGLE_PAY or SANDBOX_SQUARE_APPLE_PAY to enabled on staging only for eligible methods. Use Worker secrets so builds preserve these optional settings.
3. Test each on an eligible device with the Square sandbox. Check quantity edits, consent, cancellation, card fallback, signed callback, amount, exactly one order, QR and email, refund and capacity. Confirm the existing token and CARD settlement checks pass. Never loosen validation for an unexpected payment type.
4. Only after the price and behavior are verified, set the corresponding SQUARE_GOOGLE_PAY or SQUARE_APPLE_PAY on production to enabled. Remove that flag to disable a method. Leave live sales, card settings and other secrets alone. No real test purchase without separate authorization.

The public /tickets/preview uses simulations with all three options. It never loads Square, submits details or issues tickets.
