# Handover

Everything you need to pick up Ramadan Planner. Code, docs and CI live in this repository on `main`. The design lives in Figma.

## Where things are

| What | Where |
|---|---|
| Live site | https://ramadan.tahmid.space |
| Code | this repo, `main` (web deploys from `main` on Vercel) |
| Design system and screens | [Figma: Ramadan 2027 Design System & App](https://www.figma.com/design/obgy329uiFD871GV1NbuF8). The final system is page **10 FINAL · Category Standard × HIG v4**. Live captures of the shipped app are on page **16 Handover · Shipped 1.0.0** |
| Design tokens in code | `src/styles/globals.css` (Figma collections `v4 · Color` Light/Dark and `v4 · Layout`); contrast tests in `src/styles/tokens.contrast.test.ts` |
| Product and UX | `PRODUCT.md`, `docs/PRODUCT_SPEC.md`, `docs/UX_UI_SPEC.md` |
| Architecture | `docs/ARCHITECTURE.md`, `docs/architecture.svg` |
| Store listing text, Data safety, content rating, screenshot list | `docs/store-listing.md` |
| Android/iOS build and signing | `docs/apps.md`, `.github/workflows/android-release.yml` |
| Release notes | `CHANGELOG.md` (1.0.0) |

Code is the source of truth for tokens. On 2026-12-23 the Figma `v4 · Color` values for `text/gold`, `bg/gold-tint` (Dark) and `text/destructive` were updated to match the code.

## Store screenshots

```bash
npm ci
PWCHROME=/opt/pw-browsers/chromium node scripts/store-screenshots.mjs
```

This writes `store/play` (1080×2340), `store/ios` (1320×2868) and `store/play/feature-graphic.png` (1024×500) from the live site. `store/` is gitignored.

## Google Play closed testing (still to do)

This needs a signed-in browser on your Mac. Nothing has been created in Play Console yet.

1. Create the app "Ramadan Planner": default language bn-BD, add English, app, free. Read each declaration before you accept it.
2. Fill the store listing (bn and en) from `docs/store-listing.md`, word for word. App access: "All functionality available without special access". Ads: No. Content rating and Data safety: the answers in `docs/store-listing.md`. Target audience: 13+. Privacy policy: https://ramadan.tahmid.space/privacy.
3. Use Play App Signing (Google-managed key). Create a closed testing track, upload `app-release.aab` (built by the "Android release" workflow), and use the 1.0.0 notes from `CHANGELOG.md`. Stop at "Ready to send for review". Submitting is a separate decision.
4. Copy the **App signing key certificate** SHA-256 from Setup → App integrity → App signing. Add it to the Vercel variable `ANDROID_CERT_SHA256` (Production) along with the upload certificate fingerprint, comma separated, then redeploy. Check https://ramadan.tahmid.space/.well-known/assetlinks.json.

Upload certificate SHA-256 (public): `EB:00:61:D0:C5:36:7E:F1:3A:3B:B9:68:72:22:80:22:CC:78:98:52:4D:DE:08:D8:E5:4C:E9:68:6D:46:59:93`

## Security rules

- The upload key in `~/Developer/keys` and its password (macOS Keychain) never leave your Mac. Do not commit, print or upload them.
- Certificate fingerprints are public. Keys and passwords are not.
- Get your approval before anything irreversible: submitting for review, rolling out, paying, or accepting terms.
