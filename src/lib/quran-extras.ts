// What /api/quran?extra=… answers, shared by the server (src/server/quran-extras.ts) and the reader.
export interface AyahTafsir {
  /** Null when the text is damaged at its source. */
  short: string | null;
  /** Null for an ayah without notes. `<b>` in the text marks bold. */
  notes: { meaning: string; text: string } | null;
}

export interface AyahWord {
  arabic: string;
  /** In Latin letters. */
  sound: string;
  meaning: string;
  lang: "bn" | "en";
}
