// Gives each request a nonce (src/router.tsx hands it to Start, Clerk and the app's own inline scripts) and sends the
// policy that names it with every HTML page.
import { createMiddleware } from "@tanstack/react-start";
import { contentSecurityPolicy } from "@/config/csp";

export const cspMiddleware = createMiddleware().server(async ({ next }) => {
  const nonce = btoa(crypto.randomUUID());
  const result = await next({ context: { cspNonce: nonce } });
  const { headers } = result.response;
  if (headers.get("content-type")?.startsWith("text/html")) {
    headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
    // Every page depends on the visitor's cookies (language, session, place): no shared cache may keep it.
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "private, max-age=0, must-revalidate");
  }
  return result;
});
