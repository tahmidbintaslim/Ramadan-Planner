import { test, expect, visit, HYDRATION } from "./fixtures";
import type { Page } from "@playwright/test";

// "My Ramadan": the Ramadan status, the timetable and the clock are fixed (Ramadan 1448 in Dhaka: 9 Feb to 10 Mar 2027).
const TZ = "Asia/Dhaka";
const dhaka = (date: string, time: string) => new Date(`${date}T${time}:00+06:00`);
const dateOf = (day: number) => new Date(Date.UTC(2027, 1, 8 + day)).toISOString().slice(0, 10);

const STATUS = {
  during: (day: number) => ({ phase: "ramadan", currentDay: day, daysUntil: null, ramadanStartGregorian: null, ramadanEndGregorian: null, ramadanTotalDays: 30, decisions: [] }),
  before: { phase: "pre-ramadan", currentDay: null, daysUntil: 20, ramadanStartGregorian: "09-02-2027", ramadanEndGregorian: "10-03-2027", ramadanTotalDays: 30, decisions: [] },
  after: { phase: "post-ramadan", currentDay: null, daysUntil: null, ramadanStartGregorian: null, ramadanEndGregorian: null, hijriDay: "10", hijriMonth: 10, decisions: [] },
};

async function mock(page: Page, status: object, now: Date) {
  await page.clock.setFixedTime(now);
  await page.route(/\/api\/ramadan(\?|$)/, (route) => route.fulfill({ json: status }));
  await page.route(/\/api\/ramadan-timetable/, (route) =>
    route.fulfill({
      json: {
        days: Array.from({ length: 30 }, (_, i) => {
          const [y, m, d] = dateOf(i + 1).split("-");
          return { day: i + 1, gregorianDate: `${d}-${m}-${y}`, weekday: "Sat", sehri: "04:48", iftar: "18:06", fajr: "04:58", maghrib: "18:06" };
        }),
        location: "ঢাকা, বাংলাদেশ", timezone: TZ, hijriYear: "1448", method: "Karachi",
      },
    }),
  );
}

/** A guest's saved days, written once. */
async function seed(page: Page, from: number, to: number) {
  const days = Array.from({ length: to - from + 1 }, (_, i) => dateOf(from + i));
  await page.addInitScript((dates) => {
    if (localStorage.getItem("seeded")) return;
    localStorage.setItem("seeded", "1");
    for (const [i, d] of dates.entries()) {
      localStorage.setItem(`rp_salah_${d}`, JSON.stringify({ fajr: true, dhuhr: true, asr: i % 2 === 0, maghrib: true, isha: true }));
      localStorage.setItem(`rp_amal_${d}`, JSON.stringify(["তাহাজ্জুদ", "তারাবি"].slice(i % 2)));
    }
    localStorage.setItem("rp_fasts", JSON.stringify(dates));
  }, days);
}

const cell = (page: Page, day: number) => page.locator(`[data-day="${day}"]`);
const stat = (page: Page, key: string) => page.locator(`[data-stat="${key}"] dd`);
const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test.use({ viewport: { width: 390, height: 844 }, appLocale: "bn", timezoneId: TZ });

test("during Ramadan: the grid, a missed tick, a rest day, and the same count as /plan", async ({ page, appErrors, consoleEntries }) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && !r.url().endsWith("/api/events") && !/clerk/.test(r.url())) posts.push(r.url());
  });
  await seed(page, 1, 10);
  await mock(page, STATUS.during(12), dhaka(dateOf(12), "12:00"));

  // A tick on the plan shows here with the same count.
  await visit(page, "/plan");
  await page.getByRole("button", { name: "প্রস্তাবিত আমল যোগ করুন" }).click();
  await page.getByRole("checkbox", { name: /সেহরি ও নিয়ত/ }).click();
  await expect(page.getByTestId("plan-progress").getByRole("img")).toHaveText("১/৫");
  await page.getByTestId("plan-progress").getByRole("link", { name: "আমার রমজান দেখুন" }).click();
  await expect(page).toHaveURL(/\/progress$/);
  await expect(page.getByRole("heading", { level: 1, name: "আমার রমজান" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(cell(page, 12)).toHaveAccessibleName(/আমল ১টি/);
  await expect(cell(page, 13)).toBeDisabled();
  await expect(stat(page, "prayers")).toHaveText("৪৫");
  await expect(stat(page, "fasts")).toHaveText("১০");
  await expect(stat(page, "amal")).toHaveText("১৬");

  // Yesterday was forgotten.
  await cell(page, 11).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("checkbox", { name: "ফজর" }).click();
  await sheet.getByRole("checkbox", { name: "রোজা রেখেছি" }).click();
  await sheet.getByRole("checkbox", { name: "তারাবি" }).click();
  await sheet.getByRole("button", { name: "ঠিক আছে" }).click();
  await expect(sheet).toBeHidden();
  await expect(stat(page, "prayers")).toHaveText("৪৬");
  await expect(stat(page, "fasts")).toHaveText("১১");
  await expect(stat(page, "amal")).toHaveText("১৭");

  // A rest day says so, in words.
  await cell(page, 3).click();
  await sheet.getByRole("switch").click();
  await sheet.getByRole("button", { name: "ঠিক আছে" }).click();
  await expect(cell(page, 3)).toHaveAccessibleName(/বিরতির দিন/);

  await page.reload({ waitUntil: "load" });
  await expect(stat(page, "prayers")).toHaveText("৪৬");
  await expect(cell(page, 3)).toHaveAttribute("data-paused", "true");
  expect(posts).toEqual([]);
  expect(appErrors()).toEqual([]);
  expect(consoleEntries.filter((e) => HYDRATION.test(e.text))).toEqual([]);
});

test("a night deed ticked after midnight belongs to the evening before", async ({ page }) => {
  // 02:00 on roza 27: still the 27th night, which began on the evening of roza 26.
  await mock(page, STATUS.during(27), dhaka(dateOf(27), "02:00"));
  await visit(page, "/plan");
  await page.getByRole("checkbox", { name: /^তাহাজ্জুদ/ }).click();
  await expect(page.getByRole("checkbox", { name: /^তাহাজ্জুদ/ })).toHaveAttribute("aria-checked", "true");
  await visit(page, "/progress");
  await expect(page.locator('[data-night="27"]')).toContainText("তাহাজ্জুদ");
  await expect(page.locator('[data-night="29"]')).toBeDisabled();
  await expect(cell(page, 26)).toHaveAccessibleName(/আমল ১টি/);
  await expect(cell(page, 27)).toHaveAccessibleName(/কিছু লেখা নেই/);
});

test("after Ramadan: the recap, a kept reflection, and a picture with the chosen totals", async ({ page, appErrors }) => {
  await seed(page, 1, 30);
  await mock(page, STATUS.after, dhaka("2027-03-20", "12:00"));
  await visit(page, "/progress");
  await expect(page.getByTestId("recap")).toContainText("আপনার রমজান ১৪৪৮");
  await expect(cell(page, 30)).toHaveAccessibleName(/রোজা রেখেছি/);

  const note = page.getByRole("textbox", { name: "এই রমজান নিয়ে নিজের কথা" });
  await note.fill("ফজরের পরের সময়টা ধরে রাখতে চাই");
  await expect(page.getByText("সংরক্ষিত হয়েছে")).toBeVisible();
  await page.reload({ waitUntil: "load" });
  await expect(note).toHaveValue("ফজরের পরের সময়টা ধরে রাখতে চাই");

  const share = page.getByTestId("share-recap");
  await expect(share).toBeDisabled();
  await page.getByRole("button", { name: "রোজা রাখা হয়েছে" }).click();
  await page.evaluate(() => Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }));
  const [download] = await Promise.all([page.waitForEvent("download"), share.click()]);
  expect(download.suggestedFilename()).toBe("my-ramadan.png");
  expect(appErrors()).toEqual([]);
});

test("before Ramadan: days left and preparation, and last year's Ramadan stays folded away", async ({ page }) => {
  await mock(page, STATUS.before, dhaka("2027-01-20", "12:00"));
  await visit(page, "/progress");
  await expect(page.getByTestId("days-left")).toContainText("রমজান শুরু হতে আর ২০ দিন");
  await expect(page.getByRole("link", { name: /আমলের তালিকা/ })).toHaveAttribute("href", "/plan");
  await expect(page.getByTestId("day-grid")).toHaveCount(0);
  await expect(page.getByTestId("last-ramadan")).toHaveCount(0);
});

test("fits 320 px, also with 150% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await seed(page, 1, 27);
  await mock(page, STATUS.during(28), dhaka(dateOf(28), "20:00"));
  await visit(page, "/progress");
  await expect(cell(page, 1)).toBeVisible();
  await noOverflow(page);
  const box = (await cell(page, 1).boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => (document.documentElement.style.fontSize = "150%"));
  await noOverflow(page);
  expect((await cell(page, 1).boundingBox())!.width).toBeGreaterThanOrEqual(44);
});
