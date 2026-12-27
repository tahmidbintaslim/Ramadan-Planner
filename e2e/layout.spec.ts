import type { Page } from "@playwright/test";
import { test, expect, visit } from "./fixtures";

// Tablet, desktop and large-text geometry (#54): one reading column that lines up with the header, two columns where
// there is room, lines a person can read, and nothing running off the side.

const SCREENS = ["/today", "/timetable", "/plan", "/progress", "/quran", "/settings", "/settings/connections", "/duas", "/tasbih", "/zakat", "/reminders"];
test.use({ appLocale: "bn", timezoneId: "Asia/Dhaka" });

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Paragraphs of the screens this suite owns that average more than about 75 characters a line. */
const longLines = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("main p, main li")]
      .filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 60))
      .map((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top / 10))).size;
        return { chars: e.textContent!.length / Math.max(1, lines), text: e.textContent!.slice(0, 40) };
      })
      .filter((x) => x.chars > 78),
  );

for (const [width, height] of [[768, 1024], [1024, 1366], [1024, 768], [1280, 900], [1440, 900]] as const) {
  test(`${width}x${height}: no sideways scroll, readable lines`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const path of SCREENS) {
      await visit(page, path);
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
      // The duas and tasbih screens set their own measure.
      if (!["/duas", "/tasbih"].includes(path)) expect(await longLines(page), path).toEqual([]);
    }
  });
}

test("768: the content is one centred 640 column and the header shares its edges", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const path of ["/timetable", "/plan", "/settings", "/zakat", "/reminders"]) {
    await visit(page, path);
    const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const column = (await page.locator("main > div").first().boundingBox())!;
    const date = (await page.getByTestId("header-date").boundingBox())!;
    expect(column.width, path).toBeLessThanOrEqual(640);
    expect(Math.abs(column.x - (768 - column.width) / 2), path).toBeLessThanOrEqual(1);
    expect(Math.abs(h1.x - date.x), path).toBeLessThanOrEqual(1);
  }
});

test("desktop: the timetable has today's card and the controls beside the table; print keeps one full column", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await visit(page, "/timetable");
  const table = (await page.locator('[data-decade-panel]:visible').boundingBox())!;
  const card = (await page.getByTestId("timetable-day-card").boundingBox())!;
  const print = (await page.getByRole("button", { name: "প্রিন্ট" }).boundingBox())!;
  expect(card.x).toBeGreaterThanOrEqual(table.x + table.width);
  expect(print.x).toBeGreaterThanOrEqual(table.x + table.width);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator("[data-decade-panel] li:visible")).toHaveCount(30);
  await expect(page.getByTestId("timetable-day-card")).toBeHidden();
  expect((await page.locator("[data-decade-panel]").first().boundingBox())!.width).toBeGreaterThan(1200);
});

test("320: the header shows the whole date, and segmented buttons are 44 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.route("**/api/timings?*", (r) =>
    r.fulfill({
      json: {
        prayerTimes: { fajr: "05:02", sunrise: "06:18", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12", sehri: "04:57", iftar: "17:58" },
        hijriDate: { day: "12", month: "Ramaḍān", year: "1448", monthAr: "رَمَضان", monthBn: "রমজান" },
        timezone: "Asia/Dhaka",
      },
    }),
  );
  await visit(page, "/timetable");
  const date = page.getByTestId("header-date");
  await expect(date).not.toBeEmpty();
  expect(await date.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  for (const b of await page.locator("[data-decade]").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("a button that disables itself keeps keyboard focus", async ({ page }) => {
  await visit(page, "/tasbih");
  await page.getByTestId("tasbih-counter").click();
  const reset = page.getByRole("button", { name: "রিসেট", exact: true });
  await reset.focus();
  await page.keyboard.press("Enter");
  await expect(reset).toBeDisabled();
  await page.waitForTimeout(200);
  await expect(reset).toBeFocused();
});

test("the text size setting changes the text, and 150% fits a 320 px phone", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ramadan-planner-font-size", "150"));
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, "/settings");
  await expect(page.getByRole("main").getByText("ভাষা", { exact: true })).toHaveCSS("font-size", "25.5px");
  await page.setViewportSize({ width: 320, height: 700 });
  for (const path of [...SCREENS, "/", "/contact", "/privacy", "/sehri-iftar", "/support", "/ask"]) {
    await visit(page, path);
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
});

test("a saved text size is there before the app has loaded, so nothing jumps", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ramadan-planner-font-size", "150"));
  await page.route("**/assets/*.js", (r) => r.abort());
  await page.goto("/settings");
  await expect(page.locator("html")).toHaveCSS("font-size", "24px");
  await expect(page.getByLabel(/^Notifications/)).toHaveCount(0); // the toast region is named in the page's language
});

test.describe("English", () => {
  test.use({ appLocale: "en" });

  test("the tiles on Today hold their labels at 150% text on a 320 px phone", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ramadan-planner-font-size", "150"));
    await page.setViewportSize({ width: 320, height: 700 });
    await visit(page, "/today");
    const tiles = page.locator("section[aria-labelledby=home-companions] li a");
    await expect(tiles).toHaveCount(4);
    for (const tile of await tiles.all()) expect(await tile.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  });
});
