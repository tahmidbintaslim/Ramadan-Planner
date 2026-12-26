import { useState, type ReactNode } from "react";
import { seedCache } from "@/lib/data-cache";
import { PlaceSeedContext, type PlaceSeed } from "@/lib/place-seed";

/** Hands the server's answers to the page and, before any effect below can ask for them again, to the data cache. */
export function PlaceSeedProvider({ seed, children }: { seed: PlaceSeed | null; children: ReactNode }) {
  useState(() => seedCache(seed?.answers));
  return <PlaceSeedContext value={seed}>{children}</PlaceSeedContext>;
}
