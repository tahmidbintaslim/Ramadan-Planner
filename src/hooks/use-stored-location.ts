import { useMemo, useSyncExternalStore } from "react";
import { usePlaceSeed } from "@/lib/place-seed";
import { LOCATION_STORAGE_KEY, parseStoredLocation, subscribeStoredLocation, type StoredLocation } from "@/lib/user-location";

function readRaw(): string | null {
  try {
    return localStorage.getItem(LOCATION_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Stands for "read the place seed" in the server and hydrating renders. */
const SEEDED = "seed";

/** The location chosen on this device (before mount: the place cookie's, else null), kept in step with every save. */
export function useStoredLocation(): StoredLocation | null {
  const seeded = usePlaceSeed()?.settings?.place ?? null;
  const raw = useSyncExternalStore(subscribeStoredLocation, readRaw, () => SEEDED);
  return useMemo(() => (raw === SEEDED ? seeded : parseStoredLocation(raw)), [raw, seeded]);
}
