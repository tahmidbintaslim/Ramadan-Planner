---
name: i18n-add-language
description: Add or expand language coverage (use-intl messages, locale handling, the translations check).
---

# Skill Instructions

1. Messages live in `src/messages/bn.json` (default) and `en.json`, one namespace per area. Both files hold the same keys.
2. Components read them with `useTranslations` and `useLocale` from `@/i18n/use-intl`. No hardcoded UI strings.
3. The locale comes from a cookie, or `?lang=en` on public pages; there is no locale in the path. See `src/lib/locale.ts`,
   `src/i18n/` and the hreflang tags in `src/lib/seo.ts`. A new language touches all three.
4. Write natural Bengali, not word-for-word translation, with Bengali digits. Do not translate religious text.
5. Run `npm run translations:check` (missing and unused keys; CI runs it too).
6. Update `docs/I18N.md`. Run `npm run lint` and `npm test`.
