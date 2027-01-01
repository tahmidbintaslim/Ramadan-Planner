// Sign-out on a shared device: the next person must not see this person's notes or get their reminders.
import { CLOCK_FORMAT_KEY } from "@/lib/clock-format";
import { KNOWN_TIMINGS_KEY } from "@/lib/auto-night";
import { LOCAL_DAY_MIGRATION_KEY } from "@/lib/local-day";
import { LOCATION_EVENT, LOCATION_STORAGE_KEY } from "@/lib/user-location";
import { DATA_CACHE_KEY } from "@/lib/data-cache";
import { hasNativeReminders, replaceNativeReminders } from "@/lib/native-reminders";
import { OFFLINE_SNAPSHOT_KEY } from "@/lib/offline-snapshot-key";

/** Also read by public/offline-quran.html. */
export const ARABIC_SIZE_KEY = "rp_quran_arabic_size";
/** "yes": this device keeps the whole Quran to read offline (src/lib/quran-offline.ts); "no"; absent: not asked yet. */
export const QURAN_OFFLINE_KEY = "rp_quran_offline";

/**
 * Device settings that stay (place, clock, Arabic text size, cached public data); every other rp_* key is personal
 * and goes.
 */
const KEEP = new Set([
  LOCATION_STORAGE_KEY,
  CLOCK_FORMAT_KEY,
  KNOWN_TIMINGS_KEY,
  LOCAL_DAY_MIGRATION_KEY,
  DATA_CACHE_KEY,
  OFFLINE_SNAPSHOT_KEY,
  ARABIC_SIZE_KEY,
  QURAN_OFFLINE_KEY,
]);

export function personalStorageKeys(keys: string[]): string[] {
  return keys.filter((k) => k.startsWith("rp_") && !KEEP.has(k));
}

export async function clearPersonalDeviceData(): Promise<void> {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "");
    for (const key of personalStorageKeys(keys)) localStorage.removeItem(key);
    // The Hijri adjustment went too: screens and the place cookie follow.
    window.dispatchEvent(new Event(LOCATION_EVENT));
  } catch {
    // Storage blocked: nothing stored either.
  }
  try {
    // The iPhone and Mac keep the coming days' reminders themselves.
    if (hasNativeReminders()) await replaceNativeReminders([]);
  } catch {
    // The list is made again when the app opens.
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
  } catch {
    // No push on this device.
  }
}
