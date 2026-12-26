import { test, expect, visit } from "./fixtures";

// Settings > Fine-tune times: the user's own minutes are in every time the app shows, and never leave the device.
const TIMINGS = {
  prayerTimes: { fajr: "05:02", sunrise: "06:18", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12", sehri: "04:57", iftar: "17:58" },
  hijriDate: { day: "12", month: "Ramadan", year: "1448", monthAr: "", monthBn: "রমজান" },
  gregorianDate: "20-02-2027", timezone: "Asia/Dhaka", location: "Dhaka", source: "aladhan", calc: { method: 1, school: 1 },
};
const TIMETABLE = {
  location: "Dhaka", timezone: "Asia/Dhaka", hijriYear: "1448", source: "ifb",
  days: Array.from({ length: 30 }, (_, i) => ({
    day: i + 1,
    gregorianDate: new Date(Date.UTC(2027, 1, 9 + i)).toISOString().slice(0, 10).split("-").reverse().join("-"),
    weekday: "Sat", sehri: "04:57", fajr: "05:02", iftar: "17:58", maghrib: "17:58",
  })),
};

test.use({ timezoneId: "Asia/Dhaka", viewport: { width: 390, height: 844 }, appLocale: "en" });

test("an adjustment shows on Today, the timetable, the offline page and Auto Night, and resets", async ({ page, context }) => {
  const urls: string[] = [];
  const answer = (json: object) => (r: import("@playwright/test").Route) => {
    urls.push(r.request().url());
    return r.fulfill({ json });
  };
  await context.route(/\/api\/timings/, answer(TIMINGS));
  await context.route(/\/api\/ramadan-timetable/, answer(TIMETABLE));
  await context.route(/\/api\/ramadan\?/, answer({ phase: "ramadan", currentDay: 12 }));
  await page.clock.setFixedTime(new Date("2027-02-20T12:00:00+06:00"));

  await visit(page, "/settings/prayer-times");
  const row = page.getByTestId("fine-tune-row");
  await expect(row).toContainText("Published times");
  await row.click();
  const sheet = page.getByRole("dialog", { name: "Fine-tune times" });
  await expect(sheet.getByTestId("fine-tune-limits")).toContainText("Push and email reminders for accounts");
  const maghrib = sheet.getByTestId("fine-tune-maghrib");
  await expect(maghrib).toContainText("5:58 PM");
  await maghrib.getByRole("button", { name: "Maghrib and iftar 1 minute earlier" }).click();
  await expect(sheet.getByTestId("fine-tune-caution")).toBeVisible();
  for (let i = 0; i < 4; i += 1) await maghrib.getByRole("button", { name: "Maghrib and iftar 1 minute later" }).click();
  await expect(maghrib).toContainText("+3");
  await expect(maghrib).toContainText("6:01 PM");
  await expect(sheet.getByTestId("fine-tune-caution")).toBeHidden();
  await sheet.getByRole("button", { name: "Done" }).click();
  await expect(row).toContainText("1 changed");
  await expect(row).toBeFocused();
  // Done on the same place in the location sheet keeps them.
  await page.getByRole("main").getByRole("button", { name: /^Location/ }).click();
  await page.getByRole("dialog").getByRole("combobox").fill("Dhaka");
  await page.getByRole("dialog").getByRole("option", { name: "Dhaka" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).first().click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(row).toContainText("1 changed");
  // Auto Night's own copy of the times moved at once.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("rp_known_timings") ?? "{}").prayerTimes?.maghrib)).toBe("18:01");

  await visit(page, "/today");
  const main = page.locator("main");
  await expect(main.getByText("6:01").first()).toBeVisible();
  await expect(main.getByText("5:58")).toHaveCount(0);
  await expect(main.getByText("Hanafi Asr · adjusted by you").first()).toBeVisible();

  await visit(page, "/timetable");
  await expect(main.getByText("6:01").filter({ visible: true }).first()).toBeVisible();
  await expect(main.getByText("5:58")).toHaveCount(0);
  await expect(main.getByText(/official 1448 AH table · adjusted by you/).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rp_offline") ?? "")).toMatch(/6:01.*adjusted by you/);
  expect(await page.evaluate(() => localStorage.getItem("rp_offline"))).not.toContain("5:58");
  expect(urls.filter((u) => /maghrib|adjust/.test(u))).toEqual([]);

  // Offline too: the published times are saved, so another step needs no request.
  await visit(page, "/settings/prayer-times");
  await row.click();
  await sheet.getByRole("button", { name: "Reset" }).click();
  await expect(maghrib).toContainText("5:58 PM");
  await page.keyboard.press("Escape");
  await expect(row).toContainText("Published times");
  await visit(page, "/today");
  await expect(main.getByText("5:58").first()).toBeVisible();
  await expect(main.getByText("adjusted by you")).toHaveCount(0);
  // No appErrors() check: with this faked clock /timetable hydrates against the server's real date.
});

test("nothing overflows in the sheet at 320 px and 150% text", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ramadan-planner-font-size", "150"));
  await page.setViewportSize({ width: 320, height: 700 });
  await visit(page, "/settings/prayer-times");
  await page.getByTestId("fine-tune-row").click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  // The name is not under the stepper.
  const row = sheet.getByTestId("fine-tune-maghrib");
  const covered = await row.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector("p")!);
    const name = range.getBoundingClientRect();
    const button = el.querySelector("button")!.getBoundingClientRect();
    return name.right > button.left && name.left < button.right && name.bottom > button.top && name.top < button.bottom;
  });
  expect(covered).toBe(false);
});
