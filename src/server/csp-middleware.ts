// Gives each request a nonce (src/router.tsx hands it to Start, Clerk and the app's own inline scripts) and sends the
// policy that names it with every HTML page.
import { createMiddleware } from "@tanstack/react-start";
import { contentSecurityPolicy } from "@/config/csp";

export const cspMiddleware = createMiddleware().server(async ({ next }) => {
  const nonce = btoa(crypto.randomUUID());
  const result = await next({ context: { cspNonce: nonce } });
  const { headers } = result.response;
  if (headers.get("content-type")?.startsWith("text/html")) headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
  return result;
});
