import { expect, test, visit } from "./fixtures";
import type { Page } from "@playwright/test";

// The iPhone app's bridge (window.Capacitor.Plugins, put there by the native side before the page's own scripts).
type Pending = { id: number; title: string; schedule: { at: string } };
async function fakeIphoneApp(page: Page, display: "prompt" | "granted" | "denied", answer = "granted") {
  await page.addInitScript(
    ([display, answer]) => {
      const pending = new Map<number, unknown>();
      let state = display;
      const plugin = {
        checkPermissions: async () => ({ display: state }),
        requestPermissions: async () => ({ display: (state = answer) }),
        getPending: async () => ({ notifications: [...pending.values()] }),
        cancel: async (o: { notifications: { id: number }[] }) => o.notifications.forEach((n) => pending.delete(n.id)),
        cancelAll: async () => pending.clear(),
        schedule: async (o: { notifications: { id: number }[] }) => o.notifications.forEach((n) => pending.set(n.id, n)),
      };
      Object.assign(window, { Capacitor: { Plugins: { LocalNotifications: plugin } }, pendingReminders: () => [...pending.values()] });
      localStorage.setItem(
        "rp_reminder_rules",
        JSON.stringify([{ id: "a", type: "iftar", label: "", offsetMinutes: -10, channels: ["push"], enabled: true }]),
      );
    },
    [display, answer],
  );
  await page.route("**/api/timings*", (r) =>
    r.fulfill({
      json: { prayerTimes: { sehri: "04:57", iftar: "17:58", fajr: "05:02", sunrise: "06:20", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12" } },
    }),
  );
}
const pending = (page: Page) =>
  page.evaluate(() => JSON.parse(JSON.stringify((window as never as { pendingReminders: () => unknown[] }).pendingReminders()))) as Promise<Pending[]>;

test.use({ appLocale: "en", viewport: { width: 390, height: 844 } });

test("the iPhone app asks after a tap, then schedules the days ahead", async ({ page, appErrors }) => {
  await fakeIphoneApp(page, "prompt");
  await visit(page, "/reminders");
  const note = page.getByTestId("reminder-native-note");
  await expect(note).toContainText("Notifications are off");
  await expect(page.getByTestId("reminder-guest-note")).toHaveCount(0);
  expect(await pending(page)).toEqual([]);
  await note.getByRole("button", { name: "Turn on" }).click();
  await expect(note).toContainText("Notifications are on");
  await expect.poll(async () => (await pending(page)).length).toBeGreaterThanOrEqual(13);
  const [first] = await pending(page);
  expect(first.title).toBe("Iftar");
  // 17:48 in Dhaka.
  expect(first.schedule.at).toMatch(/T11:48:00\.000Z$/);
  expect(appErrors()).toEqual([]);
});

test("the iPhone app opens on the home page and reschedules there", async ({ page, appErrors }) => {
  await fakeIphoneApp(page, "granted");
  await visit(page, "/");
  await expect.poll(async () => (await pending(page)).length).toBeGreaterThanOrEqual(13);
  expect(appErrors()).toEqual([]);
});

test("a browser and an older iPhone app download none of it", async ({ page }) => {
  const chunks: string[] = [];
  page.on("request", (r) => {
    if (/native-reminders/.test(r.url())) chunks.push(r.url());
  });
  await page.addInitScript(() => Object.assign(window, { Capacitor: { Plugins: {} } }));
  await visit(page, "/reminders");
  await expect(page.getByTestId("reminder-guest-note")).toBeVisible();
  await expect(page.getByTestId("reminder-native-note")).toHaveCount(0);
  expect(chunks).toEqual([]);
});
