// Which features are ready to show. A feature that is off is left out of every menu (bottom nav, More sheet, side
// nav, the landing menu), the Home tiles, the landing page and the sitemap; its route still answers a direct URL
// with a calm "coming soon" page and stays noindex. Turn a flag on only when the feature works end to end in
// both languages.
export const FEATURES = {
  /** The page is built; its texts (src/lib/hadith.json) wait for a scholar's approval. */
  hadith: false,
  /** Placeholder only. */
  books: false,
  /** Placeholder only. */
  quiz: false,
  /**
   * Today's "আজকের আয়াত" card. Off until the daily_content rows carry a scholar-reviewed status (#33, #34): the
   * production rows are placeholder seed data, and unreviewed religious text is never shown.
   */
  dailyContent: false,
  duas: true,
  /**
   * The "duas from the Quran" group on /duas. Built and off: the ayahs are the app's own Quran text, but choosing them as
   * duas needs a scholar's approval first (docs/quran-duas.md).
   */
  quranDuas: false,
  /** The "every day" group on /duas: hadiths with a dua or dhikr. Built and off until a scholar approves them (docs/daily-duas.md). */
  dailyDuas: false,
  /** Bengali meanings from QuranEnc.com for the 44 ayahs damaged in our edition. A scholar checks them first (docs/ayah-meanings.md). */
  ayahMeanings: false,
  /** The niyyah wording has no source and waits for a scholar (its own reference line says so). */
  niyyah: false,
  tasbih: true,
  zakat: true,
  reminders: true,
  support: true,
  settings: true,
  /** Quran reader: the Bengali tafsir of an ayah. Off until a scholar approves the sources (docs/quran-extras.md). */
  tafsir: false,
  /** Quran reader: pronunciation and word-by-word meaning. As above, and they need QF_CLIENT_ID and QF_CLIENT_SECRET. */
  wordByWord: false,
} as const;

export type FeatureKey = keyof typeof FEATURES;

export function featureOn(key: FeatureKey): boolean {
  return FEATURES[key];
}

/** Paths that belong to a feature that is off (the route and everything below it). */
export function isHiddenPath(path: string): boolean {
  return (Object.keys(FEATURES) as FeatureKey[]).some((k) => !FEATURES[k] && (path === `/${k}` || path.startsWith(`/${k}/`)));
}
