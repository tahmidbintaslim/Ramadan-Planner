# Security hardening

This page covers the platform-level protections: HTTP headers, the CSP, rate limiting, the canonical-host redirect, and decisions that need someone with access to the Vercel and Supabase dashboards. Data isolation and secrets are in [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md).

## Deploy order

1. Apply `supabase/migrations/008_ics_secret_hash.sql` **before** deploying the code that reads `calendar_links.ics_secret_hash`. Prisma selects that column, so ICS feeds, ICS link creation and Google sync fail until it exists. The migration is idempotent. It hashes the existing secrets and clears the plaintext, and existing feed URLs keep working.
2. Deploy.
3. On the preview deployment, check the headers (see [Checking the headers](#checking-the-headers)).

## Response headers

`vercel.json` sets these on every response (`"source": "/(.*)"`):

| Header | Value | Why |
| --- | --- | --- |
| `X-Content-Type-Options` | `nosniff` | No MIME sniffing of API JSON or uploads into script/HTML. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Paths (for example the ICS secret URL) never leak to other sites in `Referer`. |
| `Permissions-Policy` | `geolocation=(self), accelerometer=(self), gyroscope=(self), magnetometer=(self), camera=(), microphone=()` | Location is used for prayer times, the motion sensors for the Qibla compass (/qibla); camera and microphone never. |
| `X-Frame-Options` | `DENY` | No framing (clickjacking). `frame-ancestors 'none'` in the CSP does the same for modern browsers. |
| `Content-Security-Policy` | see below | Enforced on every HTML page. Sent by the server, not `vercel.json`. |

The Node server build (`npm run build` without `NITRO_PRESET`, used locally and by e2e) sends the same headers: `vite.config.ts` copies the `"/(.*)"` rule from `vercel.json` into Nitro route rules (`src/config/security-headers.ts`). `vercel.json` is the single source of truth. Vercel builds leave the headers to `vercel.json`, so they are not sent twice.

### Content Security Policy (enforced)

`src/server/csp-middleware.ts` makes a nonce for each request, `src/router.tsx` hands it to TanStack Start (which puts it on its own scripts and Clerk's), and the theme scripts read it from the router. The policy text is `src/config/csp.ts`. A new third-party host must be added there, or the browser blocks it. `e2e/csp.spec.ts` fails if a page loses its nonce or something is blocked.

```
default-src 'self';
script-src 'self' 'nonce-<per request>'
  https://*.clerk.accounts.dev https://clerk.ramadan.tahmid.space   Clerk frontend API (clerk-js)
  https://*.protect.clerk.com                                             Clerk Protect (fraud checks at sign-up)
  https://challenges.cloudflare.com                                       Clerk bot protection (Turnstile)
  https://va.vercel-scripts.com                                           Vercel Analytics (debug script)
  https://static.cloudflareinsights.com                                   Cloudflare Web Analytics beacon
  https://js.stripe.com                                                   Stripe.js (donations)
  https://*.clarity.ms;                                                   Microsoft Clarity tag (public pages only)
style-src 'self' 'unsafe-inline';                 Clerk and Radix inject inline styles at runtime
img-src 'self' data: blob: https://img.clerk.com https://tile.openstreetmap.org https://*.clarity.ms;
font-src 'self' data:;                            fonts are self-hosted (@fontsource)
connect-src 'self' https://geocoding-api.open-meteo.com https://nbsbfhtsnitkchclxlwx.supabase.co https://*.clerk.accounts.dev https://clerk.ramadan.tahmid.space
  https://*.protect.clerk.com:* https://clerk-telemetry.com https://cloudflareinsights.com https://api.stripe.com
  https://*.ingest.us.sentry.io https://*.clarity.ms;
media-src 'self' https://*.mp3quran.net https://everyayah.com https://the-quran-project.github.io
  https://github.com https://raw.githubusercontent.com;      Quran audio URLs returned by /api/quran
worker-src 'self' blob:;                          /sw.js; Clerk uses blob workers
frame-src https://*.protect.clerk.com https://challenges.cloudflare.com https://js.stripe.com https://checkout.stripe.com;
form-action 'self' https://checkout.stripe.com;
manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
```

How the hosts were found:

- **Clerk**: a publishable key is `pk_(test|live)_` plus base64 of `<frontend-api-host>$`. Development instances use `<slug>.clerk.accounts.dev` (hence the wildcard). The production instance will use `clerk.ramadan.tahmid.space`. Once production runs on the production instance, drop `*.clerk.accounts.dev`.
- **OpenStreetMap** (`tile.openstreetmap.org`): the pictures of the Qibla map, asked for only while the map is on screen.
- **Clerk Protect**: Clerk's fraud checks load from `cdn.protect.clerk.com`. When they cannot run, Clerk can refuse every browser sign-up ([Require Device Intelligence checks](https://clerk.com/docs/guides/protect/protections/require-device-intelligence)). The three entries are the ones in [Clerk's CSP guide](https://clerk.com/docs/guides/secure/best-practices/csp-headers); `:*` in `connect-src` is needed because the checks also use other ports.
- **Quran audio**: `/api/quran?surah=N` returns `audio[].originalUrl` on `serverN.mp3quran.net` (the reader plays `originalUrl` first) and `audio[].url` on `github.com`, which redirects to `raw.githubusercontent.com`. Ayah audio in the source data uses `everyayah.com` and `the-quran-project.github.io`.
- **Vercel Analytics**: production loads `/_vercel/insights/script.js` and posts to `/_vercel/insights/*` (same origin). `va.vercel-scripts.com` is the debug/dev script.
- **Cloudflare Web Analytics**: the beacon loads from `static.cloudflareinsights.com` (tag in `src/routes/__root.tsx`) and posts page views and Core Web Vitals to `cloudflareinsights.com`. Cookie-free; no Cloudflare proxy in front of the site.
- **Sentry**: the browser SDK (`src/lib/monitoring.ts`, only when `VITE_SENTRY_DSN` is set) posts events to `<org>.ingest.us.sentry.io`.
- **Microsoft Clarity**: only when `VITE_CLARITY_PROJECT_ID` is set, on the public pages (`/`, `/features`, `/pricing`, `/contact`, `/privacy`), never in the store apps or under Do Not Track, and only after the visitor allows it in the cookie banner (`src/lib/consent.ts`; changed or withdrawn on `/privacy#recordings`); the tag loads from `www.clarity.ms`, its script from `scripts.clarity.ms`, and it posts to `*.clarity.ms`.
- **Peace AI search**: the Quran search ("Search by meaning", only when pressed) posts the search words from the browser to the public `peace-api` edge function on `nbsbfhtsnitkchclxlwx.supabase.co` (URL in `src/config/peace-api.ts`).
- **Stripe**: Checkout is a top-level redirect to `checkout.stripe.com`. Stripe.js and its frames are on `js.stripe.com`, and its API is `api.stripe.com`.

Notes:

- Zod 4 probes `Function("")` once and falls back when it is blocked; if the console shows that `'unsafe-eval'` line, it is harmless. Do not add `'unsafe-eval'`.
- Vercel's preview toolbar is not in the policy, so it is blocked on preview deployments.
- No reporting endpoint is configured: violations show in the browser console only.

#### Checking the headers

It has not been verified that Vercel applies `vercel.json` `headers` and `redirects` to the TanStack Start (Nitro, Build Output API) deployment. Check on the first preview:

```sh
curl -sI https://<preview>.vercel.app/ | grep -iE 'x-frame|nosniff|referrer|permissions|content-security'
curl -sI https://ramadan-planner-puce.vercel.app/today   # after promotion: 308 to the canonical host
```

If they are missing, move the rules into Nitro `routeRules` for the Vercel preset too (Nitro writes them into `.vercel/output/config.json`), and remove them from `vercel.json` so they are not sent twice.

## Rate limiting

**The real layer is the Vercel Firewall.** The app also has a small best-effort limiter (`src/server/rate-limit.ts`, wired in `src/server/api/rate-limited.ts`). It is an in-memory token bucket of 60 requests per minute per client IP, with separate buckets for `/api/timings`, `/api/ramadan`, `/api/ramadan-timetable` and `/api/push/subscribe`. Over the limit it answers 429 with `Retry-After`.

- It is per instance. Vercel runs many instances and recycles them, so a determined client gets roughly 60 × instances per minute. It only blunts one noisy client on one warm instance.
- The IP comes from Vercel's `x-real-ip` (then `x-vercel-forwarded-for` / `x-forwarded-for`), which the edge overwrites. Direct connections to the Node server have none of these headers and are not limited, so local runs and e2e are unaffected.

### Recommended Vercel Firewall rules

Configure these in Project → Firewall → Configure → New Rule (or with `vercel firewall` / the REST API). Start each in **Log** mode for a day, then switch it to **Rate Limit / Deny**.

```jsonc
[
  {
    "name": "Public proxies: 60/min per IP",
    "description": "AlAdhan/IslamicAPI-backed endpoints; a cache miss calls upstream.",
    "conditionGroup": [
      { "conditions": [{ "type": "path", "op": "re", "value": "^/api/(timings|ramadan|ramadan-timetable)$" }] }
    ],
    "action": {
      "mitigate": {
        "action": "rate_limit",
        "rateLimit": { "algo": "fixed_window", "window": 60, "limit": 60, "keys": ["ip"], "action": "deny" },
        "actionDuration": "5m"
      }
    }
  },
  {
    "name": "Push subscribe: 10/min per IP",
    "conditionGroup": [
      { "conditions": [
        { "type": "path", "op": "eq", "value": "/api/push/subscribe" },
        { "type": "method", "op": "eq", "value": "POST" }
      ] }
    ],
    "action": {
      "mitigate": {
        "action": "rate_limit",
        "rateLimit": { "algo": "fixed_window", "window": 60, "limit": 10, "keys": ["ip"], "action": "deny" },
        "actionDuration": "10m"
      }
    }
  },
  {
    "name": "ICS feeds: 30/min per IP",
    "description": "Bearer-secret URLs; slows down guessing. Calendar clients poll every few hours.",
    "conditionGroup": [
      { "conditions": [{ "type": "path", "op": "pre", "value": "/api/calendar/ics/" }] }
    ],
    "action": {
      "mitigate": {
        "action": "rate_limit",
        "rateLimit": { "algo": "fixed_window", "window": 60, "limit": 30, "keys": ["ip"], "action": "deny" },
        "actionDuration": "10m"
      }
    }
  },
  {
    "name": "Server functions: 120/min per IP",
    "conditionGroup": [
      { "conditions": [{ "type": "path", "op": "pre", "value": "/_serverFn/" }] }
    ],
    "action": {
      "mitigate": {
        "action": "rate_limit",
        "rateLimit": { "algo": "fixed_window", "window": 60, "limit": 120, "keys": ["ip"], "action": "deny" },
        "actionDuration": "5m"
      }
    }
  }
]
```

Also turn on the managed **Bot Protection** and **AI bots** rulesets (Log first). Never put a rate-limit or challenge rule in front of `/api/push/dispatch`: Vercel Cron cannot pass a challenge, and the route is already protected by the shared secret.

## Canonical host

`vercel.json` sends a 308 from `ramadan-planner-puce.vercel.app` and from the old canonical host `ramadanplanner.tahmid.space` to `https://ramadan.tahmid.space`, keeping the path (`has: [{ type: "host" }]`, so it only fires on those hosts). `/api/push/dispatch` is not redirected: Supabase pg_cron called it on the old host until migration 015 (26 December 2026).

- Preview deployments (`ramadan-planner-<hash>-<team>.vercel.app`, `ramadan-planner-git-<branch>-<team>.vercel.app`) do not match and are not redirected.
- `/api/push/dispatch` is excluded so the cron entry point is never redirected.
- If the project has another production alias on `*.vercel.app` (Project → Domains), add a second rule with that exact host. Do not use a `.*\.vercel\.app` pattern: it would catch preview hosts too.

## Push subscriptions (SSRF)

The dispatcher POSTs to every stored endpoint, so an endpoint is an outbound request target. `src/lib/push-endpoint.ts` sets the rules:

- Only https on the default port, with no credentials.
- Only these hosts: `fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com`, `web.push.apple.com`, `*.push.apple.com`.
- `p256dh` is at most 200 chars and `auth` at most 100.
- Each user keeps at most 10 subscriptions; the oldest are pruned.

The dispatcher re-checks every stored row before sending and deletes rows that fail.

## ICS feeds

- `Cache-Control: private, no-store`, so a revoked link stops working at once.
- Only the SHA-256 of the secret is stored, with a unique index. The legacy plaintext column is matched for old rows and rewritten to the hash on first use.

## Other hardening in this change

- The `ADMIN_EMAILS` check accepts only an email whose Clerk `verification.status` is `"verified"`.
- OAuth redirect URIs come from `APP_URL`/`SITE_URL`. In production they never come from the request Host; the fallback is `https://ramadan.tahmid.space`. Set `APP_URL` in the Vercel project anyway.
- The `NEXT_LOCALE` cookie is `Secure` in production.
- The `rp_place` cookie (`src/lib/place-cookie.ts`) holds a chosen district or listed city and the time settings, never a device position. The server treats it as untrusted input, answers it through the same validated, rate-limited handlers as `/api/timings`, and sends every HTML page `Cache-Control: private`.
- The CSRF exemption for `/api/stripe/webhook` is removed until the signature-verified webhook route exists. The donations change re-adds both together.

## Open item: a second app shares the Supabase project

The audit found another application's schema (`shikhbo`, including a table holding an `app_secret`) in the **same Supabase project** as this app. Nothing was changed. Both apps share one Postgres instance, one set of database roles, one service-role key, one Data API and one backup/PITR timeline. A leaked credential, a bad migration, a grant mistake or an outage in either app therefore reaches both, and the other app's secrets sit one `GRANT` away from this app's roles.

**Recommendation:** move one of the apps to its own Supabase project (`pg_dump --schema=<schema>` and restore into the new project). Then rotate the database password, the service-role key and that app's `app_secret`. Until then, keep RLS enabled on every table in both schemas, do not grant the Data API roles `USAGE` on either schema, and treat the database credentials as shared with the other app.
