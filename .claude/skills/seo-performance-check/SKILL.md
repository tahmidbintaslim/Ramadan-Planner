---
name: seo-performance-check
description: Perform an SEO + performance audit (metadata, sitemap, OG, caching) and produce a prioritized fix plan.
---

# Skill Instructions

1. Validate localized metadata for public pages (BN/EN): `head()` in `src/routes`, through `pageHead` in `src/lib/seo.ts`
2. Verify robots + sitemap (`src/server/seo-files.ts`)
3. Ensure private routes are noindex
4. Check bundle size and what each route loads
5. Recommend caching points (daily content, timings)
6. Output: P0/P1/P2 fix list + expected impact
7. Run `npm run lint` and `npm run build`
