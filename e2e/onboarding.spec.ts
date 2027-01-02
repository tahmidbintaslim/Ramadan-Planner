import type { Page } from "@playwright/test";
import { districtById } from "../src/lib/districts";
import { HYDRATION, test, expect, visit } from "./fixtures";

// First-run onboarding (design system v2, Task 11): a guest without a stored location is sent from /today to
// /welcome, shares or searches a place (no sign-up) and lands on the Home with its times; a reload skips it.

const TIMINGS = {
  prayerTimes: { fajr: "05:02", sunrise: "06:18", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12", sehri: "04:57", iftar: "17:58" },
  hijriDate: { day: "12", month: "Ramaḍān", year: "1448", monthAr: "رَمَضان", monthBn: "রমজান" },
  gregorianDate: "20-02-2027",
  timezone: "Asia/Dhaka",
  location: "ঢাকা, বাংলাদেশ",
  source: "aladhan",
};

/** Mock the Home's APIs and record the /api/timings URLs. */
async function mockApis(page: Page) {
  const timingUrls: string[] = [];
  await page.clock.setFixedTime(new Date("2027-02-20T13:00:00+06:00"));
  await page.route("**/api/timings?*", (r) => {
    timingUrls.push(r.request().url());
    return r.fulfill({ json: TIMINGS });
  });
  // The offline Quran, which onboarding turns on, is tested in quran-offline.spec.ts.
  await page.route("**/api/quran*", (r) => r.fulfill({ status: 503, json: {} }));
  await page.route("**/api/ramadan?*", (r) => r.fulfill({ json: { phase: "ramadan", currentDay: 12, hijriDay: "12", hijriMonth: 9 } }));
  return timingUrls;
}

const hero = (page: Page) => page.getByRole("region", { name: /নামাজের সময় ও কাউন্টডাউন|Prayer time and countdown/ });
/** The district in Today's header (v4: the location button above the next-prayer card). */
const place = (page: Page) => page.getByTestId("today-location");
const CONFIRM = "আমার এলাকার সময় দেখুন";

const TITLE = "আপনার অবস্থান";
const LOCATE = "আমার অবস্থান ব্যবহার করুন";
const storedPlace = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("rp_location") ?? "null"));

/** Search a Bangladesh district and take it. */
async function search(page: Page, text: string, name: RegExp) {
  await page.getByRole("combobox", { name: /জায়গার নাম/ }).fill(text);
  await page.getByRole("option", { name }).click();
}

test.use({ timezoneId: "Asia/Dhaka", viewport: { width: 390, height: 844 } });

test.describe("first run", () => {
  test.use({ onboarded: false });

  test("search a district, land on /today with it, and a reload skips onboarding", async ({ page, appErrors, consoleEntries }) => {
    const timingUrls = await mockApis(page);
    const documents: string[] = [];
    page.on("request", (r) => r.isNavigationRequest() && documents.push(new URL(r.url()).pathname));
    await visit(page, "/today");
    await expect(page).toHaveURL(/\/welcome$/);
    // A document of its own, asked for before the Home was drawn (#55), not a navigation after hydration.
    expect(documents).toEqual(["/today", "/welcome"]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITLE);
    // While gated the Home fetched nothing; and the welcome fetches none either, so nothing asked for a
    // position.
    expect(timingUrls.every((u) => /lat=23\.81&lng=90\.41/.test(u))).toBe(true);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    // No list of districts to choose from: the position, or a search.
    await expect(page.getByRole("button", { name: "সিলেট", exact: true })).toHaveCount(0);
    await search(page, "সিলেট", /সিলেট/);
    await page.getByRole("button", { name: CONFIRM }).click();

    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("সিলেট");
    // Sylhet's coordinates (2 decimals) and Bangladesh's zone, without a geolocation prompt.
    await expect.poll(() => timingUrls.some((u) => /lat=24\.90&lng=91\.87/.test(u) && /tz=Asia%2FDhaka/.test(u))).toBe(true);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("rp_location") ?? "null"));
    expect(stored).toMatchObject({ v: 2, kind: "district", districtId: "sylhet", lat: 24.9, lng: 91.87, country: "BD", method: 1, school: 1 });
    // Bangladesh keeps Karachi + Hanafi (the server adds the IFB tune).
    expect(timingUrls.some((u) => /cc=BD/.test(u) && /method=1/.test(u) && /school=1/.test(u))).toBe(true);

    await page.reload({ waitUntil: "load" });
    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("সিলেট");
    expect(appErrors()).toEqual([]);
    expect(consoleEntries.filter((e) => HYDRATION.test(e.text))).toEqual([]);
  });

  test("welcome: a language picked there switches at once and wins over the place", async ({ page, appErrors }) => {
    await mockApis(page);
    await visit(page, "/welcome");
    await page.getByRole("radio", { name: "English" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your location");
    await page.getByRole("combobox", { name: /search for a place/ }).fill("Sylhet");
    await page.getByRole("option", { name: /Sylhet/ }).click();
    await page.getByRole("button", { name: "Show my times" }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("Sylhet");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(appErrors()).toEqual([]);
  });

  test("back from Today never reopens onboarding", async ({ page }) => {
    await mockApis(page);
    await visit(page, "/");
    await visit(page, "/welcome");
    await page.getByRole("button", { name: /এখন নয়.*ঢাকা/ }).click();
    await expect(page).toHaveURL(/\/today$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/welcome/);
  });

  test("type a district (old spelling), choose it from the list", async ({ page }) => {
    await mockApis(page);
    await visit(page, "/welcome");
    const input = page.getByRole("combobox", { name: /জায়গার নাম/ });
    await input.fill("chitt");
    await page.getByRole("option", { name: /চট্টগ্রাম/ }).click();
    await expect(input).toHaveValue("চট্টগ্রাম");
    await page.getByRole("button", { name: CONFIRM }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("চট্টগ্রাম");
  });

  test("search a city worldwide: its zone, country and the country's method are stored and sent", async ({ page }) => {
    const timingUrls = await mockApis(page);
    const geocodeUrls: string[] = [];
    await page.route(/geocoding-api\.open-meteo\.com\/v1\/search/, (r) => {
      geocodeUrls.push(r.request().url());
      return r.fulfill({
        json: {
          results: [
            { id: 4887398, name: "শিকাগো", latitude: 41.85003, longitude: -87.65005, timezone: "America/Chicago", country: "যুক্তরাষ্ট্র", admin1: "ইলিনয়", country_code: "US" },
          ],
        },
      });
    });
    await visit(page, "/welcome");
    const input = page.getByRole("combobox", { name: /জায়গার নাম/ });
    await input.fill("Chicago");
    const option = page.getByRole("option", { name: /শিকাগো/ });
    await expect(option).toBeVisible();
    await expect(page.getByText("বিশ্বের শহর")).toBeVisible();
    // Debounced: one request for the whole word, in the UI language.
    expect(geocodeUrls).toHaveLength(1);
    expect(geocodeUrls[0]).toMatch(/name=Chicago&count=8&language=bn/);
    await input.press("ArrowDown");
    await input.press("Enter");
    await expect(input).toHaveValue("শিকাগো");
    await page.getByRole("button", { name: CONFIRM }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("শিকাগো");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rp_location") ?? "null"))).toMatchObject({
      v: 2, kind: "city", lat: 41.85, lng: -87.65, tz: "America/Chicago", label: "শিকাগো", country: "US", method: 2, school: 0,
    });
    // The language follows the place, although this visitor connects from Bangladesh.
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect
      .poll(() => timingUrls.some((u) => /tz=America%2FChicago/.test(u) && /cc=US&method=2&school=0/.test(u)))
      .toBe(true);
  });

  test("an unknown name is not accepted; 'later' uses the Dhaka default", async ({ page }) => {
    await mockApis(page);
    await visit(page, "/welcome");
    await page.getByRole("combobox", { name: /জায়গার নাম/ }).fill("Atlantis");
    await page.getByRole("button", { name: CONFIRM }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByText(/কোনো স্থান পাওয়া যায়নি/)).toBeVisible();

    await page.getByRole("button", { name: /এখন নয়.*ঢাকা/ }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("ঢাকা");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rp_location") ?? "null"))).toMatchObject({
      kind: "default",
      districtId: "dhaka",
    });
  });

  test("landing hero offers an account; 'open in browser' leads a first-time guest to onboarding", async ({ page }) => {
    await visit(page, "/");
    await expect(page.getByTestId("landing-sign-up")).toHaveAttribute("href", "/sign-up");
    await expect(page.getByTestId("landing-sign-up")).toHaveText("অ্যাকাউন্ট খুলুন");
    await expect(page.getByTestId("landing-sign-in")).toHaveAttribute("href", "/sign-in");
    const start = page.getByRole("link", { name: "ব্রাউজারে খুলুন" });
    await expect(start).toHaveAttribute("href", "/welcome");
    await start.click();
    await expect(page).toHaveURL(/\/welcome$/);
  });

  test("denied geolocation shows a friendly fallback", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition: (_ok: unknown, fail: (e: { code: number; PERMISSION_DENIED: number }) => void) =>
            fail({ code: 1, PERMISSION_DENIED: 1 }),
        },
      });
    });
    await visit(page, "/welcome");
    await page.getByRole("button", { name: LOCATE }).click();
    await expect(page.getByRole("status")).toHaveText(/অনুমতি মেলেনি.*জেলা বা শহর খুঁজে নিন/);
  });
});

test.describe("first run with location allowed", () => {
  test.use({ onboarded: false, geolocation: { latitude: 22.3569, longitude: 91.7832 }, permissions: ["geolocation"] });

  test("the position becomes its district, with the official times' coordinates; the position is not kept", async ({ page }) => {
    const timingUrls = await mockApis(page);
    await visit(page, "/welcome");
    await page.getByRole("button", { name: LOCATE }).click();
    await expect(page.getByRole("status")).toHaveText(/আপনি চট্টগ্রাম জেলায় আছেন/);
    await page.getByRole("button", { name: CONFIRM }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(place(page)).toHaveText("চট্টগ্রাম");
    const { lat, lng } = districtById("chattogram")!;
    expect(await storedPlace(page)).toMatchObject({ kind: "district", districtId: "chattogram", lat, lng });
    await expect.poll(() => timingUrls.some((u) => u.includes(`lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}`))).toBe(true);
    expect(timingUrls.some((u) => /lat=22\.36&lng=91\.78/.test(u))).toBe(lat === 22.36 && lng === 91.78);
  });

  test("a wrong guess is corrected with a nearby district", async ({ page }) => {
    await mockApis(page);
    await visit(page, "/welcome");
    await page.getByRole("button", { name: LOCATE }).click();
    const nearby = page.getByRole("list", { name: "আশপাশের জেলা" }).getByRole("button");
    await expect(nearby).toHaveCount(3);
    await expect(nearby.first()).toHaveAttribute("aria-pressed", "true");
    const other = (await nearby.nth(1).textContent())!;
    await nearby.nth(1).click();
    await expect(nearby.nth(1)).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: CONFIRM }).click();
    await expect(place(page)).toHaveText(other);
  });
});

test.describe("a slow location request", () => {
  test.use({ onboarded: false });
  // Like Chrome on Android: `timeout` also runs while the permission question is open. No answer when `after` is null.
  const answerAfter = (page: Page, after: number | null) =>
    page.addInitScript((ms) => {
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          getCurrentPosition: (ok: (p: unknown) => void, fail: (e: unknown) => void, { timeout }: { timeout: number }) => {
            if (ms === null) return;
            if (timeout < ms) setTimeout(() => fail({ code: 3, PERMISSION_DENIED: 1 }), timeout);
            else setTimeout(() => ok({ coords: { latitude: 22.3569, longitude: 91.7832 } }), ms);
          },
        },
      });
    }, after);

  test("one that never answers ends with the friendly fallback, and can be tried again", async ({ page }) => {
    await answerAfter(page, null);
    await visit(page, "/welcome");
    await page.getByRole("button", { name: LOCATE }).click();
    await expect(page.getByRole("button", { name: LOCATE })).toBeDisabled();
    await expect(page.getByRole("status")).toHaveText(/অবস্থান পাওয়া গেল না.*জেলা বা শহর খুঁজে নিন/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: LOCATE })).toBeEnabled();
  });

  test("allowing it late still finds the place", async ({ page }) => {
    await answerAfter(page, 14_000);
    await visit(page, "/welcome");
    await page.getByRole("button", { name: LOCATE }).click();
    await expect(page.getByRole("status")).toHaveText(/অবস্থান পাওয়া গেল না/, { timeout: 13_500 });
    await expect(page.getByRole("status")).toHaveText(/আপনি চট্টগ্রাম জেলায় আছেন/, { timeout: 5_000 });
  });

  test("a late answer does not replace a place searched meanwhile", async ({ page }) => {
    await answerAfter(page, 4_000);
    await visit(page, "/welcome");
    await page.getByRole("button", { name: LOCATE }).click();
    await search(page, "সিলেট", /সিলেট/);
    await page.waitForTimeout(5_000);
    await expect(page.getByRole("combobox", { name: /জায়গার নাম/ })).toHaveValue("সিলেট");
    await expect(page.getByRole("status")).toHaveText("");
  });
});

test.describe("location allowed abroad", () => {
  test.use({
    onboarded: false, geolocation: { latitude: 51.5074, longitude: -0.1278 }, permissions: ["geolocation"], timezoneId: "Europe/London",
    extraHTTPHeaders: { "x-vercel-ip-country": "GB" },
  });

  test("the interface is English and the times are for the rounded position", async ({ page }) => {
    const timingUrls = await mockApis(page);
    await visit(page, "/welcome");
    await page.getByRole("button", { name: "Use my location" }).click();
    await expect(page.getByRole("status")).toHaveText(/Found you: London/);
    await page.getByRole("button", { name: "Show my times" }).click();
    await expect(place(page)).toHaveText("London");
    expect(await storedPlace(page)).toMatchObject({ kind: "geo", lat: 51.51, lng: -0.13, tz: "Europe/London", country: "GB" });
    await expect.poll(() => timingUrls.some((u) => /tz=Europe%2FLondon&lat=51\.51&lng=-0\.13/.test(u))).toBe(true);
  });

  test("a place set in Bangladesh switches the interface to Bengali", async ({ page }) => {
    await mockApis(page);
    await visit(page, "/welcome");
    await page.getByRole("combobox", { name: /search for a place/ }).fill("Sylhet");
    await page.getByRole("option", { name: /Sylhet/ }).click();
    await page.getByRole("button", { name: "Show my times" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    await expect(place(page)).toHaveText("সিলেট");
  });
});

test("Today's location button opens the location sheet; Done saves the district and refetches its times", async ({ page }) => {
  const timingUrls = await mockApis(page);
  await visit(page, "/today");
  await expect(place(page)).toHaveText("ঢাকা");
  await place(page).click();
  const sheet = page.getByRole("dialog", { name: TITLE });
  await expect(sheet).toBeVisible();
  await search(page, "সিলেট", /সিলেট/);
  await sheet.getByRole("button", { name: "সম্পন্ন" }).click();
  await expect(sheet).toBeHidden();
  await expect(place(page)).toHaveText("সিলেট");
  await expect.poll(() => timingUrls.some((u) => /lat=24\.90&lng=91\.87/.test(u))).toBe(true);
  // Cancel leaves the choice as it was.
  await place(page).click();
  await search(page, "চট্টগ্রাম", /চট্টগ্রাম/);
  await sheet.getByRole("button", { name: "বাতিল" }).click();
  await expect(place(page)).toHaveText("সিলেট");
});

test("a returning guest goes straight to /today, and the landing's app link points there", async ({ page }) => {
  await mockApis(page);
  await visit(page, "/today");
  await expect(page).toHaveURL(/\/today$/);
  await expect(hero(page)).toBeVisible();
  await visit(page, "/");
  await expect(page.getByRole("link", { name: "ব্রাউজারে খুলুন" })).toHaveAttribute("href", "/today");
});

test.describe("signed in, no stored location", () => {
  test.use({ onboarded: false });

  test("a new device is asked for the place too: a default city's times could be hours off", async ({ page }) => {
    const timingUrls = await mockApis(page);
    // A non-zero __client_uat is Clerk's "a session exists" marker. Only scripts see it: the server keeps the
    // signed-out cookie (a non-zero one would start a handshake with the fake Clerk instance).
    await page.addInitScript(() => {
      const real = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
      Object.defineProperty(document, "cookie", {
        get: () => (real.get!.call(document) as string).replace(/__client_uat=\w+/, "__client_uat=1730600000"),
        set: (v: string) => real.set!.call(document, v),
      });
    });
    await visit(page, "/today");
    await expect(page).toHaveURL(/\/welcome$/);
    expect(timingUrls).toEqual([]);
  });
});

test("the timetable uses the district chosen at onboarding, without a location prompt", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "rp_location",
      JSON.stringify({ v: 1, kind: "district", districtId: "rajshahi", lat: 24.37, lng: 88.6, tz: "Asia/Dhaka", savedAt: "" }),
    );
    (window as unknown as { __geoCalls: number }).__geoCalls = 0;
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: () => void ((window as unknown as { __geoCalls: number }).__geoCalls += 1) },
    });
  });
  const urls: string[] = [];
  await page.route(/\/api\/ramadan-timetable/, (r) => {
    urls.push(r.request().url());
    return r.fulfill({ status: 503, json: { error: "x" } });
  });
  await visit(page, "/timetable");
  await expect.poll(() => urls.length).toBeGreaterThan(0);
  expect(urls[0]).toMatch(/tz=Asia%2FDhaka&lat=24\.37&lng=88\.60/);
  expect(await page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)).toBe(0);
});

test.describe("landing for a first-time visitor", () => {
  test.use({ onboarded: false });

test("landing shows today's live times for Dhaka, never sample times (#32)", async ({ page }) => {
  await mockApis(page);
  await visit(page, "/");
  const today = page.getByTestId("landing-sample");
  await expect(today).toContainText("আজ · ঢাকা");
  // The mocked answer's sehri end, the next prayer at 13:00 (Asr) and iftar, period first in Bengali.
  await expect(today).toContainText("ভোর ৪:৫৭");
  await expect(today).toContainText("পরবর্তী নামাজ");
  await expect(today).toContainText("আসর");
  await expect(today).toContainText("বিকাল ৪:১৮");
  await expect(today).toContainText("সন্ধ্যা ৫:৫৮");
  // The live card only: the amal to try further down is a sample and says so.
  await expect(today).not.toContainText("নমুনা");
  // The sources are in the footer only.
  await expect(page.locator("main")).not.toContainText("উৎস:");
  await expect(page.getByRole("contentinfo")).toContainText("AlAdhan");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "সময়সূচি" })).toHaveAttribute("href", "/timetable");
  await expect(page.locator('footer a[href="/support"]')).toBeVisible();
  // The homepage v2 sections (Figma page 11) render on the server.
  for (const [level, name] of [[2, "রমজানে যা যা দরকার"], [3, "যেকোনো ডিভাইসে ব্যবহার করুন"], [2, "সহযোগিতা"]] as const) {
    await expect(page.getByRole("heading", { level, name })).toBeVisible();
  }
});

test("the place in the landing's live card switches without leaving the page", async ({ page }) => {
  const timingUrls = await mockApis(page);
  await visit(page, "/");
  const today = page.getByTestId("landing-sample");
  await today.getByRole("button", { name: "আজ · ঢাকা" }).click();
  await search(page, "সিলেট", /সিলেট/);
  await page.getByRole("dialog").getByRole("button", { name: "সম্পন্ন" }).click();
  await expect(today).toContainText("আজ · সিলেট");
  await expect.poll(() => timingUrls.some((u) => /lat=24\.90&lng=91\.87/.test(u))).toBe(true);
  await expect(page).toHaveURL(/\/$/);
});
});
