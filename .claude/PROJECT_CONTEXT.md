# Project Context

Ramadan Planner for Bengali Muslims (BN primary, EN secondary).
Core screen: Today/Daily Planner combining:

- Ayah/Hadith/Dua cards
- Salah tracker (Fajr..Isha + Taraweeh + Tahajjud)
- Quran tracker (khatam plan: 30 para to tick off)
- Daily checklist (dhikr, istighfar, charity, good deeds)
- Day task/challenge
- Journal: Reflection + My Dua

Key constraints:

- TanStack Start (React 19, Vite, Nitro), not Next.js: pages in `src/routes`, server functions in `src/actions`, server code in `src/server`
- Clerk auth; Postgres on Supabase through Prisma only. Queries bypass RLS, so scope every query to the signed-in user in code
- Timezone correctness globally (including DST)
- Web reminders = push, email and calendar alerts (Google + ICS)
