import { test, expect, visit } from "./fixtures";

// Offline: the service worker answers a page load with offline.html, which shows the times saved on this device
// (src/lib/offline-snapshot.ts) instead of only "you are offline".
const TIMINGS = {
  prayerTimes: { fajr: "05:02", sunrise: "06:18", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12", sehri: "04:57", iftar: "17:58" },
  hijriDate: { day: "12", month: "Ramadan", year: "1448", monthAr: "", monthBn: "রমজান" },
  gregorianDate: "20-02-2027", timezone: "Asia/Dhaka", location: "Dhaka", source: "aladhan", calc: { method: 1, school: 1 },
};
const TIMETABLE = {
  location: "Dhaka", timezone: "Asia/Dhaka", hijriYear: "1448", source: "ifb",
  days: [
    { day: 12, gregorianDate: "20-02-2027", weekday: "Sat", sehri: "04:57", iftar: "17:58" },
    { day: 13, gregorianDate: "21-02-2027", weekday: "Sun", sehri: "04:56", iftar: "17:59" },
  ],
};

test.use({ timezoneId: "Asia/Dhaka", viewport: { width: 390, height: 844 }, appLocale: "en" });

test("without a connection the saved times show, never another day's", async ({ page, context }) => {
  await context.route(/\/api\/timings/, (r) => r.fulfill({ json: TIMINGS }));
  await context.route(/\/api\/ramadan-timetable/, (r) => r.fulfill({ json: TIMETABLE }));
  await context.route(/\/api\/ramadan\?/, (r) => r.fulfill({ json: { phase: "ramadan", currentDay: 12 } }));
  await page.clock.setFixedTime(new Date("2027-02-20T12:00:00+06:00"));
  await visit(page, "/today");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await expect.poll(() => page.evaluate(() => (localStorage.getItem("rp_offline") ?? "").includes("5:59"))).toBe(true);

  await context.setOffline(true);
  await page.goto("/today");
  await expect(page.getByText("You are offline")).toBeVisible();
  const today = page.locator("#today");
  await expect(today).toContainText("Dhaka");
  await expect(today).toContainText("4:57 AM");
  // The Qibla needs no connection.
  await expect(today).toContainText("West, slightly north · 278°");
  await expect(page.locator("#timetable tbody tr")).toHaveCount(2);
  await expect(page.locator("#timetable tr[aria-current='date']")).toContainText("5:58 PM");

  // Weeks later nothing saved is for today: no stale day card, and a finished timetable is gone too.
  await page.clock.setFixedTime(new Date("2027-04-20T12:00:00+06:00"));
  await page.reload();
  await expect(page.getByText("You are offline")).toBeVisible();
  await expect(page.locator("#today")).toBeHidden();
  await expect(page.locator("#timetable")).toBeHidden();
});
