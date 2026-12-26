// The user's own minute corrections to the prayer times (Settings > fine-tune times), kept with the stored location.
// Applied on the device in the shared data cache (src/lib/data-cache.ts), which every screen's times come through. The
// cache key carries them as a URL fragment: fetch never sends one, so the server and the CDN see the same request
// as everyone else's, and a new correction works offline.
// The server's own reminders, emails and calendar feeds do not know them: profiles have no column to keep them in.

export const ADJUSTABLE = ["sehri", "fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type AdjustableTime = (typeof ADJUSTABLE)[number];
/** Minutes per time; `maghrib` moves iftar too. Absent = 0. */
export type TimeAdjust = Partial<Record<AdjustableTime, number>>;
export const TIME_ADJUST_LIMIT = 30;

/** Whole, non-zero minutes within the limit; undefined when nothing is left. */
export function parseTimeAdjust(value: unknown): TimeAdjust | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const kept = ADJUSTABLE.filter((k) => Number.isInteger(v[k]) && v[k] !== 0 && Math.abs(v[k] as number) <= TIME_ADJUST_LIMIT);
  return kept.length ? Object.fromEntries(kept.map((k) => [k, v[k]])) : undefined;
}

/** "" or "#fajr=2&maghrib=-1", appended to a data-cache key. */
export function timeAdjustHash(adjust: TimeAdjust | undefined): string {
  return adjust ? `#${ADJUSTABLE.filter((k) => adjust[k]).map((k) => `${k}=${adjust[k]}`).join("&")}` : "";
}

function shift(hhmm: string, minutes: number): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!m) return hhmm;
  // Never across midnight: the time belongs to its calendar day.
  const total = Math.max(0, Math.min(1439, Number(m[1]) * 60 + Number(m[2]) + minutes));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function applyTimeAdjust<T extends object>(times: T, adjust: TimeAdjust): T {
  const out = { ...times } as Record<string, unknown>;
  for (const [key, minutes] of Object.entries({ ...adjust, iftar: adjust.maghrib })) {
    if (minutes && typeof out[key] === "string") out[key] = shift(out[key], minutes);
  }
  return out as T;
}

// The adjusted copies of each answer, so repeated reads return one object (useSyncExternalStore needs that).
const copies = new WeakMap<object, Map<string, unknown>>();

/** A /api/timings or /api/ramadan-timetable answer with the corrections in `hash` applied; anything else as it is. */
export function withTimeAdjust<T>(answer: T, hash: string): T {
  if (!answer || typeof answer !== "object") return answer;
  const known = copies.get(answer) ?? new Map<string, unknown>();
  if (known.has(hash)) return known.get(hash) as T;
  const adjust = parseTimeAdjust(Object.fromEntries([...new URLSearchParams(hash.slice(1))].map(([k, v]) => [k, Number(v)])));
  const { prayerTimes, days } = answer as { prayerTimes?: object; days?: object[] };
  if (!adjust || !(prayerTimes || days)) return answer;
  const out = {
    ...answer,
    ...(prayerTimes ? { prayerTimes: applyTimeAdjust(prayerTimes, adjust) } : {}),
    ...(days ? { days: days.map((d) => applyTimeAdjust(d, adjust)) } : {}),
    adjusted: true,
  };
  copies.set(answer, known.set(hash, out));
  return out;
}
