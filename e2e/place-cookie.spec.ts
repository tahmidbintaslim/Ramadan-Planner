import type { Page } from "@playwright/test";
import { test, expect, visit, HYDRATION } from "./fixtures";

// The place cookie (src/lib/place-cookie.ts): the server puts the visitor's own times in the HTML, and the browser
// does not ask for them again.
const SYLHET = { v: 2, kind: "district", districtId: "sylhet", lat: 24.9, lng: 91.87, tz: "Asia/Dhaka", country: "BD", method: 1, school: 1, savedAt: "" };

test.use({ timezoneId: "Asia/Dhaka", viewport: { width: 390, height: 844 }, onboarded: false });

const store = (page: Page, place: object) =>
  page.addInitScript((loc) => {
    if (location.protocol.startsWith("http") && !localStorage.getItem("rp_location")) localStorage.setItem("rp_location", JSON.stringify(loc));
  }, place);
const placeCookie = async (page: Page) => (await page.context().cookies()).find((c) => c.name === "rp_place");

test("a returning visitor's next page load carries their own times, unrequested and uncacheable", async ({ page, consoleEntries }) => {
  await store(page, SYLHET);
  await visit(page, "/");
  await expect.poll(async () => (await placeCookie(page))?.sameSite).toBe("Lax");

  const asked: string[] = [];
  page.on("request", (r) => /\/api\/(timings|ramadan)\?/.test(r.url()) && asked.push(r.url()));
  await page.evaluate(() => localStorage.removeItem("rp_data_cache_v2"));
  const res = await visit(page, "/today");
  expect(res!.headers()["cache-control"]).toContain("private");
  const html = await res!.text();
  expect(html).toContain('data-testid="pair-iftar"');
  expect(html).toContain("সিলেট");
  expect(html).not.toContain("hero-skeleton");
  await expect(page.locator("li[data-prayer]")).toHaveCount(5);
  expect(asked).toEqual([]);

  const table = await (await visit(page, "/timetable"))!.text();
  expect(table).toMatch(/data-testid="timetable-caption"[^>]*>[^<]*সিলেট/);
  await expect(page.getByTestId("timetable-caption")).toContainText("সিলেট");
  expect(consoleEntries.filter((e) => HYDRATION.test(e.text) || /Minified React error/.test(e.text))).toEqual([]);
});

test("the HTML already has the visitor's own minute corrections", async ({ page }) => {
  await store(page, SYLHET);
  await visit(page, "/today");
  const iftar = page.getByTestId("pair-iftar");
  await expect(iftar).toBeVisible();
  const plain = await iftar.textContent();

  await page.addInitScript((loc) => localStorage.setItem("rp_location", JSON.stringify(loc)), { ...SYLHET, adjust: { maghrib: 7 } });
  await visit(page, "/today");
  await expect(iftar).not.toHaveText(plain!);
  await expect.poll(async () => decodeURIComponent((await placeCookie(page))?.value ?? "")).toContain('"maghrib":7');
  const html = await (await visit(page, "/today"))!.text();
  const sent = await page.evaluate((h) => new DOMParser().parseFromString(h, "text/html").querySelector("[data-testid=pair-iftar]")?.textContent, html);
  await expect(iftar).toHaveText(sent!);
  expect(sent).not.toBe(plain);
});

test("a page rendered before midnight and opened after it moves to the new day", async ({ page, consoleEntries }) => {
  await store(page, SYLHET);
  await visit(page, "/today");
  await expect.poll(() => placeCookie(page)).toBeTruthy();
  const today = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.parse(`${today}T00:05:00+06:00`) + 86_400_000);
  await page.clock.setFixedTime(tomorrow);
  const res = await visit(page, "/today");
  expect(await res!.text()).toContain('data-testid="hero-time"');
  await expect(page.locator('li[data-prayer="fajr"]')).toHaveAttribute("data-state", "next");
  await expect(page.locator("li[data-prayer]")).toHaveCount(5);
  expect(consoleEntries.filter((e) => HYDRATION.test(e.text) || /Minified React error/.test(e.text))).toEqual([]);
});

test("a device position never reaches the cookie or the HTML", async ({ page }) => {
  await store(page, { ...SYLHET, kind: "geo" });
  await visit(page, "/today");
  await expect(page.locator("li[data-prayer]")).toHaveCount(5);
  expect(await placeCookie(page)).toBeUndefined();
  expect(await (await visit(page, "/today"))!.text()).toContain("hero-skeleton");
});
