---
name: add-api-endpoint
description: Add a TanStack Start API route or server function with validation, safe errors, Clerk auth checks, docs and tests.
---

# Skill Instructions

This app is TanStack Start (Vite, Nitro), not Next.js: there is no `src/app` and no `route.ts`.

First choose the kind:

- **Server function**, for the app's own screens: `src/actions/<name>.ts` with `createServerFn`, logic in
  `src/server/<name>-impl.ts`. Example: `src/actions/announcements.ts`.
- **API route**, for outside callers, CDN-cached public data, webhooks and feeds: `src/routes/api/<name>.ts` with
  `createFileRoute("/api/<name>")({ server: { handlers: { GET } } })`, logic in `src/server/api/<name>.ts`.
  Example: `src/routes/api/daily-content.ts`.

Then:

1. Write the failing Vitest test next to the logic file (`src/server/api/public-routes.test.ts` shows the pattern).
2. Start server files with `import "@tanstack/react-start/server-only";`. Components never import `src/server`.
3. Validate query and body with Zod or the helpers in `src/server/api/http.ts`; wrap a route handler in `guarded()`.
4. Signed-in server functions use `authMiddleware` and `callAuthed`; routes call `getAppAuthUser()`
   (`src/lib/auth/server.ts`). Filter every query by that user's id and never accept a user id from the client.
   Admin work calls `requireAdmin` (`src/server/admin-users-impl.ts`) inside the Impl, on every call.
5. Answer `{ ok: true, data }` or `{ ok: false, error: { code, message } }`. Messages are fixed strings; details go to the
   server log. Errors and personal data are `Cache-Control: no-store`.
6. Rate-limit public routes that reach an upstream service (`src/server/api/rate-limited.ts`).
7. Update `docs/api.md`.
8. Run `npm run lint`, `npx tsc --noEmit` and `npm test`. `npm run build` regenerates `src/routeTree.gen.ts`; commit it.
