// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { QURAN_OFFLINE_KEY } from "@/lib/sign-out-cleanup";

// Placeholder text, never Quran text.
const surah = (n: number) => ({ surahNo: n, totalAyah: 1, ayahs: [{ ayahNo: 1, textArabic: "x", textEnglish: "x", textBengali: "x" }] });
const files = new Map<string, unknown>();
let onPut: (key: string) => void = () => {};
const asked: string[] = [];

beforeEach(() => {
  vi.resetModules();
  files.clear();
  asked.length = 0;
  onPut = () => {};
  localStorage.clear();
  const cache = {
    keys: async () => [...files.keys()].map((k) => ({ url: `http://x${k}` })),
    match: async (k: string) => files.get(k),
    put: async (k: string, v: unknown) => {
      onPut(k);
      files.set(k, v);
    },
  };
  vi.stubGlobal("caches", { open: async () => cache });
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    const n = Number(new URL(url, "http://x").searchParams.get("surah"));
    return new Response(JSON.stringify(n ? surah(n) : []));
  });
});
const load = () => import("./quran-offline");
const saved = () => [...files.keys()].filter((k) => k.includes("text=1")).length;

it("resuming downloads the whole Quran and does not change the choice", async () => {
  const q = await load();
  await q.resumeQuranDownload();
  expect(saved()).toBe(114);
  expect(localStorage.getItem(QURAN_OFFLINE_KEY)).toBeNull();
});

it("a cancel in another tab stops this one", async () => {
  const q = await load();
  onPut = (k) => {
    if (k.includes("surah=10&")) localStorage.setItem(QURAN_OFFLINE_KEY, "no");
  };
  await q.downloadQuran();
  expect(saved()).toBeLessThan(20);
  expect(localStorage.getItem(QURAN_OFFLINE_KEY)).toBe("no");
});

it("a full device stops asking for the download on every visit", async () => {
  const q = await load();
  onPut = (k) => {
    if (k.includes("text=1")) throw new DOMException("full", "QuotaExceededError");
  };
  await q.downloadQuran();
  expect(localStorage.getItem(QURAN_OFFLINE_KEY)).toBe("no");
});
