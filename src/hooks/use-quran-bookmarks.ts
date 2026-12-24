import { useEffect, useState } from "react";
import type { LastRead } from "@/lib/quran-last-read";
import { readBookmarks, subscribeBookmarks } from "@/lib/quran-bookmarks";

/** The marked ayahs; empty on the server and in the first render, so hydration agrees. */
export function useQuranBookmarks(): LastRead[] {
  const [bookmarks, setBookmarks] = useState<LastRead[]>([]);
  useEffect(() => {
    const load = () => setBookmarks(readBookmarks());
    load();
    return subscribeBookmarks(load);
  }, []);
  return bookmarks;
}
