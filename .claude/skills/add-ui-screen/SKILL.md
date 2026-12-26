---
name: add-ui-screen
description: Add a Bengali-first screen (TanStack Router route, shadcn/ui, Tailwind) with translations, states, accessibility and tests.
---

# Skill Instructions

This app is TanStack Start, not Next.js: no App Router, Server Components or `next/*` imports.

1. Write a failing test first: Vitest with Testing Library next to the component, or Playwright in `e2e/`.
2. Create the route: `src/routes/_app.<name>.tsx` inside the app shell, `src/routes/<name>.tsx` for a marketing page. It
   holds `createFileRoute`, an optional `loader`, `head` (through `pageHead` in `src/lib/seo.ts`) and the component.
   Example: `src/routes/_app.duas.tsx`.
3. Put the screen in `src/components/<area>/`. Routes render on the server and hydrate, so read `localStorage`, the clock
   and `window` in effects, never during the first render.
4. Load private data with the server functions in `src/actions/*`; never import `src/server` or Prisma in a component.
5. Reuse `src/components/ui`, the `rp-*` type classes and colour tokens (`src/styles/globals.css`), and `Link` from
   `@/components/shared/link`.
6. Add every string to both `src/messages/bn.json` and `en.json`, in natural Bengali, with Bengali digits in bn
   (`src/lib/locale-number.ts`). Run `npm run translations:check`.
7. Religious text comes only from the app's sourced data, always with its reference. Never write or reword it.
8. Handle loading, empty, error, guest and offline. A new `rp_*` localStorage key needs a decision in
   `src/lib/sign-out-cleanup.ts`.
9. `_app` pages are noindex by default. A public page sets `index, follow` and joins `src/server/seo-files.ts`.
10. Link it from `src/components/layout/nav-items.tsx` if it needs a menu entry, and add it to `ROUTES` in
    `e2e/pages.spec.ts`.
11. Check 320 px, 390 px and desktop, light and dark, bn and en, 150% text, keyboard and 44 px targets. Take screenshots
    and look at them.
12. Run `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` (updates `src/routeTree.gen.ts`; commit it) and the
    affected Playwright specs.
