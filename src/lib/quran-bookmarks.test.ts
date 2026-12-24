// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JUZ_STARTS } from "./juz";
import { parseBookmarks, readBookmarks, subscribeBookmarks, toggleBookmark } from "./quran-bookmarks";

beforeEach(() => localStorage.clear());

describe("Quran bookmarks", () => {
  it("adds newest first, removes on the second tap and tells subscribers", () => {
    const changed = vi.fn();
    const stop = subscribeBookmarks(changed);
    toggleBookmark({ surah: 2, ayah: 255 });
    toggleBookmark({ surah: 18, ayah: 10 });
    expect(readBookmarks()).toEqual([{ surah: 18, ayah: 10 }, { surah: 2, ayah: 255 }]);
    toggleBookmark({ surah: 18, ayah: 10 });
    expect(readBookmarks()).toEqual([{ surah: 2, ayah: 255 }]);
    expect(changed).toHaveBeenCalledTimes(3);
    stop();
  });

  it("drops invalid entries and survives corrupt storage", () => {
    expect(parseBookmarks('[{"surah":1,"ayah":2},{"surah":115,"ayah":1},null,"x"]')).toEqual([{ surah: 1, ayah: 2 }]);
    expect(parseBookmarks("{broken")).toEqual([]);
    expect(parseBookmarks('{"surah":1}')).toEqual([]);
  });
});

it("juz starts are 30 places in reading order", () => {
  expect(JUZ_STARTS).toHaveLength(30);
  const order = JUZ_STARTS.map(([s, a]) => s * 1000 + a);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
