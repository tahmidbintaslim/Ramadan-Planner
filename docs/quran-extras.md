# Tafsir, pronunciation and word-by-word meaning: what to approve

**Status: waiting for a scholar.** Built into the Quran reader and switched off (`tafsir` and `wordByWord` in `src/config/features.ts`). While
a flag is off, the server answers 404 and the reader shows nothing.

The texts are not in this repository. The server reads them from the publisher when somebody opens them (`src/server/quran-extras.ts`) and passes
them on unchanged; the CDN keeps the answers. So a scholar approves the sources, by reading samples, not each text.

| In the app | Source | Terms | Samples |
| --- | --- | --- | --- |
| Short tafsir, Bengali | Al-Mukhtasar in Interpreting the Noble Quran, V1.0.0, QuranEnc.com | Republishing allowed: unchanged, with source and version, no improper ads | [1](https://quranenc.com/en/browse/bengali_mokhtasar/1), [2](https://quranenc.com/en/browse/bengali_mokhtasar/2), [112](https://quranenc.com/en/browse/bengali_mokhtasar/112) |
| Translation and notes, Bengali | Abu Bakr Zakaria, QuranEnc.com | As above | [1](https://quranenc.com/en/browse/bengali_zakaria/1), [2](https://quranenc.com/en/browse/bengali_zakaria/2), [112](https://quranenc.com/en/browse/bengali_zakaria/112) |
| Pronunciation (Latin letters) and word-by-word meaning (Bengali, English) | Quran Foundation API (Quran.com) | [Developer terms](https://api-docs.quran.foundation/legal/developer-terms/): kept for one week at most, never in a repository | Quran.com, word by word turned on |

Checked over the whole Quran on 30 December 2026:

- The short tafsir has a text for all 6,236 ayahs, but 1,049 of them hold broken letters from an old Bengali font (2:255, 1:7). The app leaves those out
  and says so; never retype them. The notes exist for 3,608 ayahs, 680 of those 1,049 among them, and none is damaged.
- No source was found that lets us use Bengali-letter pronunciation or a tafsir in English.

## To decide

1. May both tafsir sources be shown? They explain some verses about Allah's attributes in one school's way (2:255 for one).
2. May the notes, which belong to Abu Bakr Zakaria's translation, stand beside our Muhiuddin Khan translation? The app shows his translation above them.
3. May pronunciation be shown in Latin letters, with the line that asks people to learn by listening or from a teacher?

## To turn on

First name the version of Zakaria's translation in its credit line (QuranEnc asks for source and version), and give
`/api/quran?extra=` its own rate limit: each new ayah is a request to the publisher.

1. `tafsir`: set the flag to `true`.
2. `wordByWord`: create a free backend app at <https://dev-console.quran.foundation/projects/new>, accept its terms, put `QF_CLIENT_ID` and `QF_CLIENT_SECRET`
   (production) in Vercel, then set the flag to `true`. Try one short and one long surah: this part was tested without a key.
