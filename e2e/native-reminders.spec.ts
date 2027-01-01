import type { Page } from "@playwright/test";
import { test, expect, visit } from "./fixtures";

// The iPhone app's reminders, with a stand-in for the bridge Capacitor puts in the page: the site must hand iOS the
// coming days' list, replace it when a rule or the place changes, and clear it when the last rule is turned off.

test.use({ viewport: { width: 390, height: 844 }, appLocale: "en", timezoneId: "Asia/Dhaka" });

type Pending = { id: number; title: string; body: string; schedule: { at: string } };
const pending = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("ios_pending") ?? "[]") as Pending[]);

async function iosApp(page: Page, display = "prompt") {
  await page.addInitScript((start) => {
    const read = () => JSON.parse(localStorage.getItem("ios_pending") ?? "[]") as { id: number }[];
    const write = (list: { id: number }[]) => localStorage.setItem("ios_pending", JSON.stringify(list));
    const native: Record<string, (o: { notifications: { id: number }[] }) => unknown> = {
      checkPermissions: () => ({ display: localStorage.getItem("ios_permission") ?? start }),
      requestPermissions: () => {
        if (start === "prompt") localStorage.setItem("ios_permission", "granted");
        return { display: localStorage.getItem("ios_permission") ?? start };
      },
      schedule: ({ notifications }) => {
        const ids = notifications.map((n) => n.id);
        write([...read().filter((n) => !ids.includes(n.id)), ...notifications]);
        return { notifications: ids.map((id) => ({ id })) };
      },
      getPending: () => ({ notifications: read() }),
      cancel: ({ notifications }) => write(read().filter((n) => !notifications.some((c) => c.id === n.id))),
    };
    Object.assign(window, {
      webkit: { messageHandlers: { bridge: {} } },
      Capacitor: {
        PluginHeaders: [
          { name: "LocalNotifications", methods: Object.keys(native).map((name) => ({ name, rtype: "promise" })) },
        ],
        nativePromise: async (_plugin: string, method: string, options: never) => native[method](options),
      },
    });
    // WKWebView has neither.
    Reflect.deleteProperty(window, "Notification");
    Reflect.deleteProperty(window, "PushManager");
  }, display);
  // One iftar for every day, a minute later each day; another in Sylhet.
  await page.route("**/api/timings?*", (route) => {
    const q = new URL(route.request().url()).searchParams;
    const day = Number(q.get("date")!.slice(-2));
    const hour = q.get("lat") === "23.81" ? "17" : "18";
    const iftar = `${hour}:${String(day).padStart(2, "0")}`;
    return route.fulfill({
      json: {
        prayerTimes: { sehri: "04:57", fajr: "05:02", sunrise: "06:20", dhuhr: "12:14", asr: "16:00", maghrib: iftar, isha: "19:40", iftar },
        hijriDate: { day: "1", month: "Ramadan", year: "1448", monthAr: "", monthBn: "" },
        gregorianDate: q.get("date"),
        timezone: "Asia/Dhaka",
        location: "Dhaka",
      },
    });
  });
}

const RULE = { id: "r1", type: "iftar", label: "", offsetMinutes: -10, channels: ["push"], enabled: true };

test("turning reminders on asks once and schedules the next 7 days; changes replace the list", async ({ page, appErrors }) => {
  await iosApp(page);
  await page.clock.install({ time: new Date("2027-02-20T07:00:00Z") });
  await page.addInitScript((rule) => {
    if (!localStorage.getItem("rp_reminder_rules")) localStorage.setItem("rp_reminder_rules", JSON.stringify([rule]));
  }, RULE);
  await visit(page, "/reminders");
  const note = page.getByTestId("reminder-guest-note");
  await expect(note).toContainText("Notifications are off");
  expect(await pending(page)).toEqual([]);

  await note.getByRole("button", { name: "Turn on" }).click();
  await expect(note).toContainText("Reminders for up to 7 days ahead come even when the app is closed");
  await expect.poll(async () => (await pending(page)).map((n) => n.schedule.at)).toEqual([
    "2027-02-20T11:10:00.000Z",
    "2027-02-21T11:11:00.000Z",
    "2027-02-22T11:12:00.000Z",
    "2027-02-23T11:13:00.000Z",
    "2027-02-24T11:14:00.000Z",
    "2027-02-25T11:15:00.000Z",
    "2027-02-26T11:16:00.000Z",
  ]);
  expect((await pending(page))[0]).toMatchObject({ id: 1, title: "Iftar", body: expect.stringMatching(/^Iftar at 5:20\s?PM$/) });

  // Another place: other times, still seven.
  await page.evaluate(() => {
    const loc = JSON.parse(localStorage.getItem("rp_location")!);
    localStorage.setItem("rp_location", JSON.stringify({ ...loc, districtId: "sylhet", lat: 24.9, lng: 91.87 }));
  });
  await page.reload();
  await expect.poll(async () => (await pending(page))[0]?.schedule.at).toBe("2027-02-20T12:10:00.000Z");
  expect(await pending(page)).toHaveLength(7);

  // The only rule off: nothing is left on the phone.
  await page.getByTestId("reminder-rules").getByRole("switch").click();
  await expect.poll(() => pending(page)).toEqual([]);
  expect(appErrors()).toEqual([]);
});

test("after a no, the page points to the device settings and nothing is scheduled", async ({ page }) => {
  await iosApp(page, "denied");
  await page.addInitScript((rule) => localStorage.setItem("rp_reminder_rules", JSON.stringify([rule])), RULE);
  await visit(page, "/reminders");
  const note = page.getByTestId("reminder-guest-note");
  await expect(note).toContainText("Allow notifications for this app in your device settings");
  await expect(note.getByRole("button")).toHaveCount(0);
  expect(await pending(page)).toEqual([]);
});
