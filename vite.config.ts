import { defineConfig, loadEnv } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { FEATURES } from "./src/config/features";
import { securityHeaders } from "./src/config/security-headers";

// Public keys the client bundle reads from import.meta.env.VITE_*. Deployments that still only define the
// Next.js-era names (NEXT_PUBLIC_*) get them mapped here at build time, so a missing rename in the Vercel
// project does not break sign-in or push. Only public (publishable) values are mapped; never secrets.
const PUBLIC_FALLBACKS: Record<string, string> = {
  VITE_CLERK_PUBLISHABLE_KEY: "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  VITE_VAPID_PUBLIC_KEY: "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
};

/** A Node server build: no preset (the default) or an explicit node preset, and not a Vercel build. */
function isNodeServerBuild(env: Record<string, string | undefined>): boolean {
  if (env.VERCEL) return false;
  const preset = env.NITRO_PRESET;
  return !preset || /^node([-_]|$)/.test(preset);
}

// Nitro picks its preset from NITRO_PRESET (CI and Vercel builds use NITRO_PRESET=vercel -> .vercel/output);
// without it the build is a Node server in .output/.
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  // A compile-time constant, so the texts waiting for a scholar's approval are not even in the browser files (_app.duas.tsx, _app.hadith.index.tsx).
  const define: Record<string, string> = {
    "import.meta.env.QURAN_DUAS": JSON.stringify(FEATURES.quranDuas),
    "import.meta.env.HADITH": JSON.stringify(FEATURES.hadith),
  };
  for (const [target, legacy] of Object.entries(PUBLIC_FALLBACKS)) {
    if (!env[target] && env[legacy]) define[`import.meta.env.${target}`] = JSON.stringify(env[legacy]);
  }
  return {
    // Resolves the "@/*" alias from tsconfig.json.
    resolve: { tsconfigPaths: true },
    define,
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              // Route code splitting left 50-60 tiny shared chunks per page (each lucide icon, helper and hook its
              // own file): on Slow 4G every extra request costs a round trip. Modules shared by two or more chunks
              // are merged into one vendor and one app chunk; route-only code stays in its route's chunk.
              codeSplitting: {
                groups: [
                  // Only the support form and signed-in saves use zod; in "vendor" every page would download it.
                  { name: "zod", test: /node_modules[\\/]zod[\\/]/, priority: 3 },
                  { name: "vendor", test: /node_modules[\\/]/, minShareCount: 2, priority: 2 },
                  { name: "app", test: /[\\/]src[\\/]/, minShareCount: 2, priority: 1 },
                ],
              },
            },
          },
        },
      },
    },
    plugins: [
      nitro({
        plugins: ["./src/server/nitro-plugin.ts"],
        // Vercel functions run in Seoul (icn1), beside the Supabase database (ap-northeast-2); also set in
        // vercel.json. Written into the function's .vc-config.json so the prebuilt output carries it too.
        vercel: { functions: { regions: ["icn1"] } },
        // Node server builds (no NITRO_PRESET, or node-server/node-cluster/...): pre-compress the static assets (JS, CSS, fonts) as .br/.gz, served
        // when the browser accepts them. Vercel compresses on its CDN, so its build skips this. HTML responses
        // are rendered per request and stay uncompressed on the Node server.
        compressPublicAssets: isNodeServerBuild(env) ? { gzip: true, brotli: true } : false,
        // Node server builds (local, e2e) send the same security headers that vercel.json sets on Vercel, so
        // tests see production behaviour. Vercel builds leave them to vercel.json (one source per platform).
        ...(isNodeServerBuild(env) ? { routeRules: { "/**": { headers: securityHeaders() } } } : {}),
      }),
      tailwindcss(),
      tanstackStart(),
      viteReact(),
    ],
  };
});
