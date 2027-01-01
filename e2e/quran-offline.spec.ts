import type { BrowserContext, Page } from "@playwright/test";
import { test, expect, visit } from "./fixtures";

// The Quran without a connection: opened surahs, the whole-Quran download, and public/offline-quran.html.
// The ayahs here are placeholders ("test arabic 2:1"), never Quran text.
const COUNT = 3;
const names = (n: number) => ({
  surahNo: n, nameArabic: "س", nameArabicLong: "س", nameEnglish: `Name ${n}`, nameTranslation: "Test", nameBengali: `নাম ${n}`,
  revelationPlace: "Mecca", totalAyah: COUNT,
});
const surah = (n: number) => ({
  ...names(n), audio: {},
  ayahs: Array.from({ length: COUNT }, (_, i) => ({
    ayahNo: i + 1, textArabic: `test arabic ${n}:${i + 1}`, textArabicClean: "", audio: {},
    textEnglish: i === 1 ? `a patient sample ${n}` : `sample ${n}`, textBengali: `নমুনা ${n}`,
  })),
});

/** Answers /api/quran and records the surahs asked for; `fail` makes one of them fail. */
async function quranApi(context: BrowserContext, opts: { fail?: number; delay?: number } = {}) {
  const asked: number[] = [];
  await context.route(/\/api\/quran/, async (route) => {
    const q = new URL(route.request().url()).searchParams;
    const n = Number(q.get("surah"));
    if (q.has("reciters")) return route.fulfill({ json: [{ id: 1, name: "R" }] });
    if (q.has("audioReciter")) return route.fulfill({ json: {} });
    if (q.has("q")) return route.abort();
    if (!n) return route.fulfill({ json: Array.from({ length: 114 }, (_, i) => names(i + 1)) });
    if (q.has("text")) asked.push(n);
    if (opts.delay) await new Promise((r) => setTimeout(r, opts.delay));
    return n === opts.fail ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: surah(n) });
  });
  return { asked, opts };
}

const savedCount = (page: Page) =>
  page.evaluate(async () => (await (await caches.open("rp-quran-v1")).keys()).filter((r) => r.url.includes("text=1")).length);

/**
 * Opens a surah and waits until it is kept; returns its first ayah. The text is the server's own when it can reach its
 * source, else the placeholder above, so tests compare with what was on screen.
 */
async function openSurah(page: Page, n: number): Promise<string> {
  await visit(page, `/quran/${n}`);
  const first = page.locator("#ayah-1 [lang=ar]");
  await expect(first).toBeVisible();
  await expect.poll(() => page.evaluate((k) => caches.match(k).then(Boolean), `/api/quran?surah=${n}&text=1`)).toBe(true);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  return first.innerText();
}

async function downloadAll(page: Page) {
  await visit(page, "/quran");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.getByTestId("quran-download").getByRole("button", { name: "Download" }).click();
  await expect(page.getByText("The whole Quran is on this device")).toBeVisible();
}

test.use({ appLocale: "en", timezoneId: "Asia/Dhaka", viewport: { width: 390, height: 844 } });

test("an opened surah stays readable without a connection; others say they are not here", async ({ page, context }) => {
  await quranApi(context);
  const text = await openSurah(page, 112);
  await context.setOffline(true);
  await page.goto("/quran/112");
  await expect(page.getByText("You are offline")).toBeVisible();
  await expect(page.locator("#ayah-1 [lang=ar]")).toHaveText(text);
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].some((f) => f.family.includes("Amiri Quran"))))).toBe(true);

  await page.goto("/quran/50");
  await expect(page.getByText("This surah is not saved on this device.")).toBeVisible();
  await expect(page.locator("a[href='/quran/112']")).toBeVisible();

  // Any other page: the offline page, with a way to the saved surah.
  await page.goto("/today");
  await page.getByRole("link", { name: "Read the Quran (1 surah saved)" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Quran" })).toBeVisible();
});

test("the offline Quran: list, search, references, text size, next surah, continue reading", async ({ page, context, consoleEntries }) => {
  await quranApi(context);
  await downloadAll(page);
  await context.setOffline(true);

  await page.goto("/quran/2#ayah-3");
  await expect(page.getByRole("heading", { level: 1, name: "Name 2" })).toBeVisible();
  await expect(page.locator("#ayah-3")).toBeInViewport();
  await expect(page.locator("#ayah-3 p[lang=en]")).toHaveText("sample 2");
  await page.getByLabel("Arabic text size").selectOption({ label: "Aa · Very large" });
  await page.reload();
  await expect(page.locator("#ayah-1 [lang=ar]")).toHaveCSS("font-size", "42px");
  await page.getByRole("link", { name: "Next surah" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Name 3" })).toBeVisible();

  await page.evaluate(() => localStorage.setItem("rp_quran_last_read", '{"surah":7,"ayah":2}'));
  await page.getByRole("link", { name: "Saved surahs" }).click();
  await expect(page.getByRole("status")).toHaveText("114 surahs saved on this device");
  await expect(page.getByRole("link", { name: /Continue reading/ })).toHaveAttribute("href", "/quran/7#ayah-2");
  const search = page.getByRole("searchbox");
  await search.fill("patien");
  await expect(page.getByRole("status")).toHaveText("114 ayahs found");
  await expect(page.locator("mark").first()).toHaveText("patient");
  await search.fill("৩:২");
  await page.locator("a[href='/quran/3#ayah-2']").click();
  await expect(page).toHaveURL(/\/quran\/3#ayah-2$/);
  expect(consoleEntries.filter((e) => e.type === "pageerror")).toEqual([]);
});

test("moving to an opened surah inside the running app works when the connection drops", async ({ page, context }) => {
  await quranApi(context);
  const text = await openSurah(page, 113);
  await openSurah(page, 112);
  await context.setOffline(true);
  await page.getByRole("link", { name: "Next Surah" }).click();
  await expect(page).toHaveURL(/\/quran\/113$/);
  await expect(page.locator("#ayah-1 [lang=ar]")).toHaveText(text);
});

test("the running app searches the saved surahs when the connection drops, and keeps the search in the address", async ({ page, context }) => {
  await quranApi(context);
  await downloadAll(page);
  await context.setOffline(true);
  await page.getByRole("searchbox").fill("patient sample");
  await expect(page.getByText("only the surahs saved on this device were searched: 114 ayahs found")).toBeVisible();
  await expect(page.getByTestId("ayah-results").getByRole("link")).toHaveCount(20);
  await expect(page.getByTestId("ayah-results").getByRole("link").first()).toContainText("1:2");
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.getByTestId("ayah-results").getByRole("link")).toHaveCount(40);
  await expect(page).toHaveURL(/\/quran\?q=patient(\+|%20)sample$/);
});

test("no page HTML and no API answer but the Quran text is ever stored", async ({ page, context }) => {
  await quranApi(context);
  await openSurah(page, 2);
  await visit(page, "/today");
  await visit(page, "/quran");
  const stored = await page.evaluate(async () => {
    const out: string[] = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) {
        const type = (await caches.match(request))!.headers.get("Content-Type") ?? "";
        const url = new URL(request.url);
        if (/html/.test(type) || url.pathname.startsWith("/api/")) out.push(url.pathname + url.search);
      }
    }
    return out.sort();
  });
  expect(stored).toEqual(["/api/quran", "/api/quran?surah=2&text=1", "/offline-quran.html", "/offline.html"]);
});

test("the whole Quran downloads, stops on a failure, continues where it stopped, and can be removed", async ({ page, context }) => {
  const api = await quranApi(context, { fail: 60 });
  await visit(page, "/quran");
  const card = page.getByTestId("quran-download");
  await expect(card).toContainText("about 5 MB of space and 1.3 MB of data");
  await card.getByRole("button", { name: "Download" }).click();
  await expect(card.getByRole("status")).toContainText("The download stopped", { timeout: 15_000 }); // after the retries
  const saved = await savedCount(page);
  expect(saved).toBeGreaterThan(50);
  expect(saved).toBeLessThan(114);

  // A reload in between: it goes on by itself, with the rest only.
  api.opts.fail = undefined;
  api.asked.length = 0;
  await page.reload();
  await expect(card).toContainText("The whole Quran is on this device", { timeout: 15_000 });
  expect(api.asked).toHaveLength(114 - saved);
  await expect(card.getByRole("button", { name: /Download/ })).toHaveCount(0);

  await context.setOffline(true);
  await page.goto("/quran/114");
  await expect(page.getByRole("heading", { level: 1, name: "Name 114" })).toBeVisible();
  await context.setOffline(false);
  await visit(page, "/quran");
  await card.getByRole("button", { name: "Remove from device" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(card.getByRole("button", { name: "Download", exact: true })).toBeVisible();
  expect(await savedCount(page)).toBe(0);
});

test("a download can be cancelled", async ({ page, context }) => {
  const api = await quranApi(context, { delay: 100 });
  await visit(page, "/quran");
  const card = page.getByTestId("quran-download");
  await card.getByRole("button", { name: "Download" }).click();
  await expect(card).toContainText("8 of 114");
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(card.getByRole("button", { name: "Download the rest" })).toBeVisible();
  await expect(card.getByRole("status")).toBeEmpty();
  const asked = api.asked.length;
  await page.waitForTimeout(500);
  expect(api.asked).toHaveLength(asked);
});

test.describe("the question in onboarding", () => {
  test.use({ onboarded: false });

  test("on by default: the whole Quran downloads after the first screen", async ({ page, context }) => {
    await quranApi(context);
    await visit(page, "/welcome");
    await expect(page.getByRole("switch", { name: "Read the Quran offline?" })).toBeChecked();
    await page.getByRole("button", { name: /Not now/ }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect.poll(() => savedCount(page), { timeout: 20_000 }).toBe(114);
  });

  test("switched off: nothing downloads", async ({ page, context }) => {
    const api = await quranApi(context);
    await visit(page, "/welcome");
    await page.getByRole("switch", { name: "Read the Quran offline?" }).click();
    await page.getByRole("button", { name: /Not now/ }).click();
    await expect(page).toHaveURL(/\/today$/);
    await page.waitForTimeout(4000); // the download would start after 3 s
    expect(api.asked).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("rp_quran_offline"))).toBe("no");
  });
});
