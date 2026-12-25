// One day of a guest's Ramadan as the trackers store it on the device: rp_salah_<date>, rp_quran_<date>,
// rp_journal_<date> (useGuestData) and rp_amal_<date>, the titles ticked that day. The plan's own lists only remember
// the last tick of each item, so past days are kept here. Signed-in users have the same record in their daily log.
import { pruneLocalHistory } from "@/lib/local-history";

export interface DayRecord {
  prayers: Record<string, boolean>;
  quran: { para: string; surah: string; ayah: string; pages: string };
  /** Titles of the amal ticked that day (the daily log's `checklist`). */
  amal: string[];
  journal: { reflection: string; myDua: string };
}

export const EMPTY_DAY: DayRecord = {
  prayers: {},
  quran: { para: "", surah: "", ayah: "", pages: "" },
  amal: [],
  journal: { reflection: "", myDua: "" },
};

const FAMILY = { prayers: "rp_salah", quran: "rp_quran", amal: "rp_amal", journal: "rp_journal" } as const;
const FIELDS = Object.keys(FAMILY) as (keyof DayRecord)[];

/** Sent after a write; the plan's progress listens to it too. */
export const DAY_RECORDS_EVENT = "rp-tracker-updated";

function stored(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** Only strings and booleans of the expected fields: storage can be hand-edited or from another version. */
function fields<T extends Record<string, string>>(empty: T, raw: unknown): T {
  const from = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(Object.keys(empty).map((k) => [k, typeof from[k] === "string" ? from[k] : ""])) as T;
}

export function readGuestDay(dateISO: string): DayRecord {
  const prayers = stored(`rp_salah_${dateISO}`);
  const amal = stored(`rp_amal_${dateISO}`);
  return {
    prayers: prayers && typeof prayers === "object" ? (prayers as Record<string, boolean>) : {},
    quran: fields(EMPTY_DAY.quran, stored(`rp_quran_${dateISO}`)),
    amal: Array.isArray(amal) ? amal.filter((x): x is string => typeof x === "string") : [],
    journal: fields(EMPTY_DAY.journal, stored(`rp_journal_${dateISO}`)),
  };
}

/** Saves the given parts of one day; false when the device did not keep them. */
export function writeGuestDay(dateISO: string, patch: Partial<DayRecord>): boolean {
  try {
    for (const field of FIELDS) {
      if (!patch[field]) continue;
      localStorage.setItem(`${FAMILY[field]}_${dateISO}`, JSON.stringify(patch[field]));
      pruneLocalHistory(FAMILY[field]);
    }
  } catch {
    return false; // storage blocked or full
  }
  window.dispatchEvent(new Event(DAY_RECORDS_EVENT));
  return true;
}

/** `amal` with `title` added or taken out. */
export const withAmal = (amal: readonly string[], title: string, done: boolean): string[] => [
  ...amal.filter((x) => x !== title),
  ...(done ? [title] : []),
];
