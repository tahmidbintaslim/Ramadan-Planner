import type { Page } from "@playwright/test";
import { test, expect, visit } from "./fixtures";

// /qibla: the direction for the stored place (Dhaka in the fixtures) on any device, and the live compass on phones.

// Chrome allows the motion sensors by default, but answers "denied" in a test browser: allow them as on a real phone.
test.use({ permissions: ["accelerometer", "gyroscope", "magnetometer"] });

/** Keeps sending one compass reading, as a phone's sensor does. */
async function point(page: Page, type: string, reading: Record<string, unknown>) {
  await page.evaluate(
    ([type, reading]) => {
      const w = window as unknown as { __sensor?: number };
      window.clearInterval(w.__sensor);
      w.__sensor = window.setInterval(() => window.dispatchEvent(Object.assign(new Event(type), reading)), 16);
    },
    [type, reading] as const,
  );
}

test.beforeEach(({ page }) =>
  page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' })),
);

test("a computer: a map with the line to the Kaaba that follows when it is moved, and a code to open it on a phone", async ({ page, appErrors }) => {
  await visit(page, "/qibla");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
  await expect(page).toHaveTitle(/কিবলা/);
  const card = page.getByTestId("qibla-card");
  const map = card.getByRole("application");
  await expect(map.locator("path")).toHaveCount(2);
  await expect(map.getByRole("link", { name: "OpenStreetMap" })).toBeVisible();
  await expect(card.getByTestId("qibla-state")).toHaveText("পশ্চিম, সামান্য উত্তরে");
  await expect(page.getByTestId("qibla-details")).toContainText("৫,১৭২ কিমি");
  await expect(card).toContainText("২৭৮°");
  await expect(page.getByTestId("qibla-phone")).toBeVisible();
  // Zoomed out and dragged east, the middle of the map is another country with another direction.
  const line = () => map.locator("path").last().getAttribute("d");
  const before = await line();
  for (let i = 0; i < 8; i++) {
    await map.getByRole("button", { name: "ছোট করুন" }).click();
    await page.waitForTimeout(300);
  }
  const box = (await map.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 200, box.y + 60, { steps: 8 });
  await page.mouse.up();
  await expect(card).not.toContainText("২৭৮°");
  expect(await line()).not.toBe(before);
  // The compass is for the saved place; back on the map, it is where it was left and says the same.
  const words = await card.getByTestId("qibla-state").textContent();
  await card.getByRole("radio", { name: "কম্পাস" }).click();
  await expect(card).toContainText("২৭৮°");
  await card.getByRole("radio", { name: "মানচিত্র" }).click();
  await expect(card.getByTestId("qibla-state")).toHaveText(words!);
  await expect(card).not.toContainText("২৭৮°");
  // The place can be changed here.
  await page.getByTestId("qibla-details").getByRole("button").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(appErrors()).toEqual([]);
});

test("without a compass the dial is turned by hand, and says which way to turn", async ({ page }) => {
  await visit(page, "/qibla");
  const card = page.getByTestId("qibla-card");
  await expect(card).toHaveAttribute("data-status", "none");
  await card.getByRole("radio", { name: "কম্পাস" }).click();
  await expect(page.getByRole("img", { name: "কিবলা পশ্চিম, সামান্য উত্তরে, উত্তর থেকে ডানে ২৭৮°" })).toBeVisible();
  const slider = card.getByRole("slider", { name: /মুখের দিক/ });
  await slider.fill("180");
  await expect(card.getByTestId("qibla-state")).toHaveText("ডানে ঘুরুন ৯৮°");
  await slider.fill("278");
  await expect(card).toHaveAttribute("data-facing", "true");
});

test.describe("moving", () => {
  test.use({ permissions: ["geolocation"], geolocation: { latitude: 23.81, longitude: 90.41, accuracy: 5 } });
  test("the way someone walks gives the direction to turn", async ({ page, context }) => {
    await visit(page, "/qibla");
    const card = page.getByTestId("qibla-card");
    await card.getByRole("button", { name: "আমার অবস্থান দেখান" }).click();
    await expect(card).toContainText("হাঁটুন");
    await page.waitForTimeout(500);
    // 22 metres to the north.
    await context.setGeolocation({ latitude: 23.8102, longitude: 90.41, accuracy: 5 });
    await expect(card.getByTestId("qibla-state")).toHaveText("বাঁয়ে ঘুরুন ৮২°");
    // Still free to zoom out while positions keep coming.
    const scale = () => card.locator(".leaflet-tile").last().getAttribute("src");
    await expect.poll(scale).toContain("/17/");
    await card.getByRole("button", { name: "ছোট করুন" }).click();
    await context.setGeolocation({ latitude: 23.8104, longitude: 90.41, accuracy: 5 });
    await page.waitForTimeout(600);
    await expect.poll(scale).toContain("/16/");
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, appLocale: "en" });

  test("Android: the dial follows the phone, says which way to turn, and says when it faces the Qibla", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __buzz: unknown[] };
      w.__buzz = [];
      navigator.vibrate = (p) => (w.__buzz.push(p), true);
    });
    await visit(page, "/qibla");
    const card = page.getByTestId("qibla-card");
    // alpha counts anticlockwise: 120 is a phone pointing to 240.
    await point(page, "deviceorientationabsolute", { absolute: true, alpha: 120, beta: 10, gamma: 0 });
    await expect(card.getByTestId("qibla-state")).toHaveText("Turn right 38°");
    await expect(card).toHaveAttribute("data-facing", "false");
    await point(page, "deviceorientationabsolute", { absolute: true, alpha: 60, beta: 10, gamma: 0 });
    await expect(card.getByTestId("qibla-state")).toHaveText("Turn left 22°");
    await point(page, "deviceorientationabsolute", { absolute: true, alpha: 82, beta: 10, gamma: 0 });
    await expect(card.getByTestId("qibla-state")).toHaveText("You are facing the Qibla");
    await expect(card).toHaveAttribute("data-facing", "true");
    await expect(page.getByRole("status").filter({ hasText: "You are facing the Qibla" })).toHaveCount(1);
    const buzzes = () => page.evaluate(() => (window as unknown as { __buzz: unknown[] }).__buzz.length);
    // The needle swept across the Qibla on the way, so count from here.
    const before = await buzzes();
    expect(before).toBeGreaterThan(0);

    await page.getByRole("switch", { name: "Vibrate when facing the Qibla" }).click();
    await point(page, "deviceorientationabsolute", { absolute: true, alpha: 180, beta: 10, gamma: 0 });
    await expect(card).toHaveAttribute("data-facing", "false");
    await point(page, "deviceorientationabsolute", { absolute: true, alpha: 82, beta: 10, gamma: 0 });
    await expect(card).toHaveAttribute("data-facing", "true");
    expect(await buzzes()).toBe(before);
  });

  test("iOS: a tap turns the compass on, and a refusal keeps the fixed dial", async ({ page }) => {
    await page.addInitScript(() => {
      delete (Window.prototype as unknown as Record<string, unknown>).ondeviceorientationabsolute;
      delete (window as unknown as Record<string, unknown>).ondeviceorientationabsolute;
      let tapped = false;
      window.addEventListener("click", () => (tapped = true), true);
      const api = window.DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> };
      api.requestPermission = () =>
        tapped ? Promise.resolve(sessionStorage.getItem("answer") ?? "granted") : Promise.reject(new Error("NotAllowedError"));
    });
    await visit(page, "/qibla");
    const card = page.getByTestId("qibla-card");
    await expect(card).toHaveAttribute("data-status", "ask");
    await expect(card.getByTestId("qibla-state")).toHaveText("West, slightly north");
    await card.getByRole("button", { name: "Turn on the compass" }).click();
    await point(page, "deviceorientation", { webkitCompassHeading: 300, webkitCompassAccuracy: 30, alpha: 1, beta: 0, gamma: 0 });
    await expect(card.getByTestId("qibla-state")).toHaveText("Turn left 22°");
    await expect(card).toContainText("less accurate right now");

    await page.evaluate(() => sessionStorage.setItem("answer", "denied"));
    await page.reload();
    await card.getByRole("button", { name: "Turn on the compass" }).click();
    // The map takes over; the dial says why it does not turn by itself.
    await expect(card.getByRole("application")).toBeVisible();
    await card.getByRole("radio", { name: "Compass" }).click();
    await expect(card.getByTestId("qibla-no-sensor")).toContainText("not allowed");
    await expect(card.getByTestId("qibla-state")).toHaveText("West, slightly north");
  });

  test.describe("no place yet", () => {
    test.use({ onboarded: false });
    test("the location picker opens from the page and the direction follows", async ({ page }) => {
      await visit(page, "/qibla");
      const card = page.getByTestId("qibla-card");
      await card.getByRole("button", { name: "Choose a place" }).click();
      const sheet = page.getByRole("dialog");
      await sheet.getByRole("combobox").fill("Dhaka");
      await sheet.getByRole("option", { name: "Dhaka" }).first().click();
      await sheet.getByRole("button", { name: "Done" }).first().click();
      await expect(sheet).toBeHidden();
      await expect(card.getByTestId("qibla-state")).toHaveText("West, slightly north");
    });
  });
});

for (const appLocale of ["bn", "en"] as const) {
  test.describe(`${appLocale} at 320 px`, () => {
    test.use({ viewport: { width: 320, height: 700 }, appLocale });
    test("nothing overflows at 150% text", async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("ramadan-planner-font-size", "150"));
      await visit(page, "/qibla");
      await expect(page.getByTestId("qibla-state")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  });
}
