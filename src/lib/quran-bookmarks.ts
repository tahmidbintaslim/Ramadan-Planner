// Ayahs the reader marked, kept on this device only (localStorage), like the last-read position. Newest first.
import { parseLastRead, type LastRead } from "@/lib/quran-last-read";

const KEY = "rp_quran_bookmarks";
const CHANGED = "rp:quran-bookmarks";

const same = (a: LastRead, b: LastRead) => a.surah === b.surah && a.ayah === b.ayah;

/** Valid entries only: storage can be hand-edited or from another version. */
export function parseBookmarks(raw: string | null): LastRead[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.flatMap((v) => parseLastRead(JSON.stringify(v ?? null)) ?? []) : [];
  } catch {
    return [];
  }
}

export function readBookmarks(): LastRead[] {
  try {
    return parseBookmarks(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

/** Adds or removes one ayah and returns the new list (unchanged when storage is blocked or full). */
export function toggleBookmark(target: LastRead): LastRead[] {
  const list = readBookmarks();
  const next = list.some((b) => same(b, target)) ? list.filter((b) => !same(b, target)) : [target, ...list];
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    return list;
  }
  window.dispatchEvent(new Event(CHANGED));
  return next;
}

/** Calls back on a change in this tab or another. */
export function subscribeBookmarks(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange();
  };
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
