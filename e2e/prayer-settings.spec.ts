import { test, expect, visit } from "./fixtures";

// Settings → Location & prayer times: method, Asr school and Hijri adjustment are kept on the device, and every
// timings request carries them. The returning guest's stored location is a v1 value (fixtures), migrated to BD.

test.use({ timezoneId: "Asia/Dhaka", viewport: { width: 390, height: 844 }, appLocale: "en" });

test("method, Asr and Hijri adjustment are saved and sent with the timings requests", async ({ page, appErrors }) => {
  await page.route("**/api/timings?*", (r) => {
    return r.fulfill({ json: { prayerTimes: { fajr: "05:02", sunrise: "06:18", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12", sehri: "04:57", iftar: "17:58" }, hijriDate: { day: "1", month: "Ramaḍān", year: "1448", monthAr: "", monthBn: "" }, gregorianDate: "20-02-2027", timezone: "Asia/Dhaka", location: "Dhaka", source: "aladhan", calc: { method: 1, school: 1, country: "BD" } } });
  });
  await page.route("**/api/ramadan?*", (r) => r.fulfill({ json: { phase: "pre-ramadan", currentDay: null } }));

  await visit(page, "/settings/prayer-times");
  const card = page.getByTestId("location-prayer-card");
  await expect(page.getByRole("heading", { level: 1, name: "Location & prayer times" })).toBeVisible();
  await expect(card.getByTestId("calc-method-value")).toHaveText("Karachi");
  await expect(card.getByTestId("calc-asr").getByRole("button", { name: "Hanafi" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByText("Times from AlAdhan")).toBeVisible();
  // The device-zone default (Bangladesh → Karachi) must not differ between the server HTML and hydration (React #418).
  expect(appErrors()).toEqual([]);
  // The label and the method name never overlap (#49).
  const label = (await card.getByRole("button", { name: /Calculation method/ }).locator("span").first().boundingBox())!;
  const value = (await card.getByTestId("calc-method-value").boundingBox())!;
  expect(label.x + label.width).toBeLessThanOrEqual(value.x + 1);

  await card.getByRole("button", { name: /Calculation method/ }).click();
  await expect(card.getByRole("radio", { name: "Karachi (University of Islamic Sciences)" })).toBeVisible();
  await card.getByRole("radio", { name: /Muslim World League/ }).click();
  await expect(card.getByRole("radio", { name: /Muslim World League/ })).toHaveAttribute("aria-checked", "true");
  await card.getByTestId("calc-asr").getByRole("button", { name: "Standard" }).click();
  await card.getByTestId("calc-hijri").getByRole("button", { name: "+1 days" }).click();

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("rp_location") ?? "null"));
  expect(stored).toMatchObject({ v: 2, country: "BD", method: 3, school: 0 });
  expect(await page.evaluate(() => localStorage.getItem("rp_hijri_adjust"))).toBe("1");

  await visit(page, "/today");
  // Asked with the new settings by the server (from the place cookie) or, when the source is slow, by the browser.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("rp_data_cache_v2") ?? ""))
    .toMatch(/api\/timings\?[^"]*cc=BD&method=3&school=0&hadj=1/);
  await expect(page.locator("li[data-prayer]")).toHaveCount(5);
});

for (const appLocale of ["en", "bn"] as const) {
  test.describe(appLocale, () => {
    test.use({ appLocale });
    for (const scale of [100, 150]) {
      test(`calculation method stays readable at ${scale}%`, async ({ page }) => {
        await page.addInitScript((fontScale) => localStorage.setItem("ramadan-planner-font-size", String(fontScale)), scale);
        await page.setViewportSize({ width: 320, height: 844 });
        await visit(page, "/settings/prayer-times");
        const value = page.getByTestId("calc-method-value");
        await expect(value).toBeVisible();
        const row = value.locator("..");
        const label = row.locator("span").first();
        await expect(label).toHaveCSS("font-size", `${17 * scale / 100}px`);
        await expect(value).toHaveCSS("font-size", `${15 * scale / 100}px`);
        await row.click();
        const longMethod = page.getByRole("radio", { name: appLocale === "en" ? /Muslims of Russia/ : /রাশিয়ার/ });
        await longMethod.click();
        await expect(value).toHaveText((await longMethod.innerText()).trim());
        for (const width of [320, 360, 390, 430]) {
          await page.setViewportSize({ width, height: 844 });
          const [l, v] = await Promise.all([label.boundingBox(), value.boundingBox()]);
          expect(l!.x + l!.width).toBeLessThanOrEqual(v!.x);
          expect(v!.width).toBeGreaterThan(16);
          await expect.poll(() => value.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        }
      });
    }
  });
}
