// The Content-Security-Policy of every page, sent by src/server/csp-middleware.ts with a nonce per request (a static
// header in vercel.json cannot carry one). docs/security.md says why each host is listed.
const CLERK = "https://*.clerk.accounts.dev https://clerk.ramadan.tahmid.space";

const DIRECTIVES = {
  "default-src": "'self'",
  "script-src": `'self' ${CLERK} https://*.protect.clerk.com https://challenges.cloudflare.com https://va.vercel-scripts.com https://static.cloudflareinsights.com https://js.stripe.com https://*.clarity.ms`,
  "style-src": "'self' 'unsafe-inline'",
  "img-src": "'self' data: blob: https://img.clerk.com https://tile.openstreetmap.org https://*.clarity.ms",
  "font-src": "'self' data:",
  "connect-src": `'self' https://geocoding-api.open-meteo.com https://nbsbfhtsnitkchclxlwx.supabase.co ${CLERK} https://*.protect.clerk.com:* https://clerk-telemetry.com https://cloudflareinsights.com https://api.stripe.com https://*.ingest.us.sentry.io https://*.clarity.ms`,
  "media-src": "'self' https://*.mp3quran.net https://everyayah.com https://the-quran-project.github.io https://github.com https://raw.githubusercontent.com",
  "worker-src": "'self' blob:",
  "frame-src": "https://*.protect.clerk.com https://challenges.cloudflare.com https://js.stripe.com https://checkout.stripe.com",
  "form-action": "'self' https://checkout.stripe.com",
  "manifest-src": "'self'",
  "object-src": "'none'",
  "base-uri": "'self'",
  "frame-ancestors": "'none'",
};

/** Only scripts carrying this request's nonce, or files from the listed hosts, may run. */
export function contentSecurityPolicy(nonce: string): string {
  return Object.entries(DIRECTIVES)
    .map(([name, value]) => `${name} ${value}${name === "script-src" ? ` 'nonce-${nonce}'` : ""}`)
    .join("; ");
}
