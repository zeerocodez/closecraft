# WhatsApp Embedded Signup — switch-on runbook

Clients only have a WhatsApp number. Embedded Signup lets them connect it
inside CloseCraft: **Settings → WhatsApp → Connect WhatsApp with Facebook**.
They log in with Facebook, pick or create their Business Portfolio, WhatsApp
Business Account (WABA) and phone number in Meta's popup, and approve.
CloseCraft then automatically receives the WABA ID + Phone Number ID, exchanges
the popup's code server-side for a client-scoped token, subscribes the WABA to
the app (inbound webhook), registers the number for sending, and stores the
token encrypted. The manual Phone Number ID / WABA ID / system-user token form
stays in Settings as an advanced fallback.

Code: `src/lib/integrations/whatsapp/embeddedSignup.ts`,
`src/app/api/integrations/whatsapp/embedded-signup/route.ts`,
`src/app/(saas)/settings/WhatsAppConfigCard.tsx`. The button only appears when
`META_APP_ID` and `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` are set; until then
Settings says plainly that Facebook connect is not switched on yet.

## What Emmanuel must do in Meta (one time)

App: the existing CloseCraft Meta app (business type, WhatsApp product added).

1. **Business verification** — Meta Business Settings → Security Centre.
   The Zeerocodes portfolio must be verified. (Advertising being clear is not
   the same thing; verification gates App Review.)
2. **Create the Embedded Signup configuration** — App Dashboard → WhatsApp →
   Embedded Signup Builder (or Facebook Login for Business → Configurations):
   - Variation: **WhatsApp Embedded Signup**
   - Assets: WhatsApp Business Accounts + WhatsApp phone numbers only
   - Permissions: `whatsapp_business_management`, `whatsapp_business_messaging`
     only — nothing else (extra scopes stall App Review)
   - Token: Business Integration System User, never-expiring
   - Enable the WhatsApp Business app onboarding (coexistence) option so
     clients can keep their number on the WhatsApp Business app
   - Copy the **Configuration ID**.
3. **Facebook Login settings** — App Dashboard → Facebook Login → Settings:
   - Client OAuth Login, Web OAuth Login, Enforce HTTPS, Embedded Browser
     OAuth Login, Strict Mode for redirect URIs, Login with the JavaScript SDK: ON
   - Allowed Domains: `closecrafthq.com` and `www.closecrafthq.com`
   - Valid OAuth Redirect URIs (exact, byte for byte):
     `https://www.closecrafthq.com/api/integrations/meta/callback`
     (and the apex variant if that host serves the app)
4. **WhatsApp webhook** — App Dashboard → WhatsApp → Configuration:
   - Callback URL: `https://www.closecrafthq.com/api/webhooks/whatsapp`
   - Verify token: the same value as `WHATSAPP_VERIFY_TOKEN` in Vercel
   - Subscribe to the `messages` field (plus template/account fields already used)
5. **App Review — Advanced Access** for `whatsapp_business_management`,
   `whatsapp_business_messaging` and `public_profile`. This is the hard gate:
   with Standard Access the popup works for people with a role on the app
   (Emmanuel) and fails for real clients. Submit with a screencast of
   Settings → Connect WhatsApp with Facebook → popup → connected inbox, and
   explain: clients connect their own WhatsApp number to receive and reply to
   their customer enquiries inside CloseCraft; no data is shared with third
   parties; tokens are stored encrypted.
6. **Vercel env vars** (Production), then redeploy:
   - `META_APP_ID` — numeric app ID (already used by Meta Lead Ads)
   - `META_APP_SECRET` — app secret (server only, never in chat)
   - `WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID` — Configuration ID from step 2
   - `WHATSAPP_VERIFY_TOKEN` — matches step 4
   - `WHATSAPP_LIVE_DISPATCH_ENABLED=true` — only when ready for live sends
   - Never create `ENCRYPTION_KEY` (stored tokens were encrypted with the
     `AUTH_SECRET` fallback; a new key makes them unreadable).

## Verify like a client (before promising it)

1. Use a Facebook account with **no role on the CloseCraft app** and a real
   WhatsApp number that is not already connected.
2. Sign up / sign in to CloseCraft → Settings → WhatsApp →
   **Connect WhatsApp with Facebook**. Complete the popup: login → business →
   WhatsApp account → number (verification code) → approve. If the number has
   a two-step PIN, enter it in the PIN field first; if CloseCraft sets a new
   PIN, the screen shows it once — save it.
3. Confirm Settings shows Connected with the display number, then
   **Verify with Meta** (reachable + WABA subscribed) and **Verify Webhook**.
4. From another phone, WhatsApp the connected number. The enquiry must land
   in the workspace Inbox. Reply from the inbox (human-approved) and confirm
   delivery. Send STOP and confirm suppression.
5. Only after all four pass is "connect your WhatsApp number in minutes"
   a claim we may make to clients.

## Known limits, stated plainly

- Until steps 1–6 above are done and App Review grants Advanced Access, the
  Facebook button does not launch for clients; Settings shows the manual
  fallback and says so. Do not promise self-serve WhatsApp connection before
  the no-role test passes.
- A number already shared with another provider can be refused by Meta inside
  the popup; the client must disconnect it there first (or use coexistence if
  it is on the WhatsApp Business app).
- If the WABA has several numbers and Meta does not report which was picked,
  CloseCraft refuses to guess and asks the client to reconnect and select the
  number in the popup.
- The exchanged token is client-scoped and not refreshable like a user token;
  if it is revoked, the client simply runs Connect with Facebook again.
