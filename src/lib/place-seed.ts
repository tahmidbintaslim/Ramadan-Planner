// What the server render already knows about the visitor's place (from the place cookie) and the answers it fetched for
// it, keyed by the URLs the browser would request (as they came: peekSeed applies the minute corrections). Hooks read it
// for the server and hydrating renders only; after hydration localStorage and the data cache (seeded with the same
// answers) take over.
import { createContext, useContext } from "react";
import type { PlaceSettings } from "@/lib/place-cookie";
import type { RamadanStatus } from "@/lib/ramadan-date";
import type { RamadanTimetable } from "@/lib/ramadan-timetable";
import type { TimingData } from "@/types/database";

export interface PlaceSeed {
  /** The server's render time (ms), so date-dependent markup hydrates as it was sent. */
  now: number;
  settings: PlaceSettings | null;
  answers: Record<string, TimingData | RamadanStatus | RamadanTimetable>;
}

/** Null on client navigations. */
export const PlaceSeedContext = createContext<PlaceSeed | null>(null);
export const usePlaceSeed = () => useContext(PlaceSeedContext);
