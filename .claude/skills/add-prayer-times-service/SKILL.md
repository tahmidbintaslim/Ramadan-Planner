---
name: add-prayer-times-service
description: Add a timings service for prayer/sehri/iftar and Hijri date per location/timezone with caching and fallbacks.
---

# Skill Instructions

1. Extend what exists: `src/lib/prayer-times.ts` (AlAdhan), `src/lib/local-prayer-times.ts` (local fallback),
   `src/lib/ifb-1448.ts` (official Bangladesh timetable) and `src/server/api/timings.ts` (`GET /api/timings`)
2. Keep the caching per location and date, and keep the source shown to the user honest
3. Always display user timezone/location label in UI
4. Add tests for timezone/DST edge cases
5. Update docs:
   - `docs/content.md` or `docs/troubleshooting.md`
6. Run `npm run lint`
