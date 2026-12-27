// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReminderRuleDTO } from "@/actions/planner";
import { WithIntl } from "@/components/prayer/test-utils";
import { shellUrls } from "@/hooks/use-shell-day";
import { isFresh, resetDataCacheForTests } from "@/lib/data-cache";
import { resetGuestReminderStoreForTests, writeGuestReminderRules } from "@/lib/guest-reminders";
import { clearPersonalDeviceData } from "@/lib/sign-out-cleanup";
import { writeStoredLocation, type StoredLocation } from "@/lib/user-location";

const auth = vi.hoisted(() => ({ value: { user: null, loading: false, isGuest: true } as Record<string, unknown> }));
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => auth.value }));
const actions = vi.hoisted(() => ({ listReminderRulesAction: vi.fn() }));
vi.mock("@/actions/planner", () => actions);

import { NativeReminderCard, NativeReminderSync, planReminders } from "./native-reminders";
import { NativeReminders } from "./native-reminders-loader";
import { REMINDER_RULES_EVENT, setNativePermission } from "./use-guest-local-reminders";

const TIMES = { sehri: "04:57", iftar: "17:58", fajr: "05:02", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12" };
const rule = (over: Partial<ReminderRuleDTO> = {}): ReminderRuleDTO => ({
  id: "r", type: "iftar", label: "", offsetMinutes: -10, channels: ["push"], enabled: true, ...over,
});
const place = (over: Partial<StoredLocation> = {}): StoredLocation => ({
  v: 2, kind: "geo", lat: 23.81, lng: 90.41, tz: "Asia/Dhaka", country: "BD", method: 1, school: 1, savedAt: "", ...over,
});

type Item = { id: number; title: string; body: string; sound?: string; schedule: { at: Date } };

/** The plugin as LocalNotificationsPlugin.swift behaves: same id replaces, an empty cancel is refused. */
function fakePlugin(display: "prompt" | "granted" | "denied", answer: "granted" | "denied" = "granted") {
  const pending = new Map<number, Item>();
  const state = { display: display as string };
  const plugin = {
    checkPermissions: vi.fn(async () => ({ display: state.display })),
    requestPermissions: vi.fn(async () => ({ display: (state.display = answer) })),
    getPending: vi.fn(async () => ({ notifications: [...pending.values()] })),
    cancel: vi.fn(async ({ notifications }: { notifications: { id: number }[] }) => {
      if (!notifications.length) throw new Error("Must provide a notifications array");
      for (const { id } of notifications) pending.delete(id);
    }),
    cancelAll: vi.fn(async () => pending.clear()),
    schedule: vi.fn(async ({ notifications }: { notifications: Item[] }) => {
      for (const n of notifications) pending.set(n.id, n);
    }),
  };
  vi.stubGlobal("Capacitor", { Plugins: { LocalNotifications: plugin } });
  const at = () => [...pending.values()].map((n) => n.schedule.at.toISOString()).sort();
  return { plugin, pending, state, at };
}

const wake = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));
const show = (locale: "bn" | "en" = "en") =>
  render(
    <WithIntl locale={locale}>
      <NativeReminderSync />
      <NativeReminderCard />
    </WithIntl>,
  );

beforeEach(() => {
  // 13:00 in Dhaka.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-20T07:00:00Z") });
  auth.value = { user: null, loading: false, isGuest: true };
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ prayerTimes: TIMES })));
  writeStoredLocation(place());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
  localStorage.clear();
  resetDataCacheForTests();
  resetGuestReminderStoreForTests();
  setNativePermission(null);
});

describe("planReminders", () => {
  const day = (n: number) => `2027-03-${String(n).padStart(2, "0")}`;
  const days = Array.from({ length: 14 }, (_, i) => ({ day: day(i + 1), prayerTimes: TIMES }));

  it("keeps the 64 nearest, in time order across rules", () => {
    const rules = (["sehri", "fajr", "dhuhr", "asr", "iftar", "isha"] as const).map((type) => rule({ id: type, type }));
    const out = planReminders(rules, days, "Asia/Dhaka", new Date("2027-02-28T18:00:00Z"));
    expect(out).toHaveLength(64);
    const ms = out.map((o) => o.at.getTime());
    expect(ms).toEqual([...ms].sort((a, b) => a - b));
    // Six a day: ten full days and the first four of the eleventh.
    expect(out.at(-1)!.at.toISOString()).toBe("2027-03-11T10:08:00.000Z");
  });

  it("follows the place's zone, over a clock change too", () => {
    const out = planReminders([rule({ offsetMinutes: 0 })], [13, 14].map((n) => ({ day: day(n), prayerTimes: TIMES })), "America/New_York", new Date("2027-03-13T00:00:00Z"));
    expect(out.map((o) => o.at.toISOString())).toEqual(["2027-03-13T22:58:00.000Z", "2027-03-14T21:58:00.000Z"]);
  });
});

describe("NativeReminderSync", () => {
  it("schedules a guest's reminders for the days ahead, with a sound", async () => {
    const { pending, at } = fakePlugin("granted");
    writeGuestReminderRules([rule()]);
    show();
    await waitFor(() => expect(pending.size).toBe(14));
    expect(at()[0]).toBe("2027-02-20T11:48:00.000Z");
    expect(at().at(-1)).toBe("2027-03-05T11:48:00.000Z");
    expect(pending.get(1)).toMatchObject({ title: "Iftar", body: "It's almost time for Iftar", sound: "default" });
  });

  it("does the same again on every return without duplicates, and moves on with the day", async () => {
    const { plugin, pending, at } = fakePlugin("granted");
    writeGuestReminderRules([rule()]);
    show();
    await waitFor(() => expect(pending.size).toBe(14));
    const first = at();
    await wake();
    await waitFor(() => expect(plugin.schedule).toHaveBeenCalledTimes(2));
    expect(at()).toEqual(first);
    vi.setSystemTime(new Date("2027-02-21T07:00:00Z"));
    await wake();
    await waitFor(() => expect(at()[0]).toBe("2027-02-21T11:48:00.000Z"));
    expect(pending.size).toBe(14);
  });

  it("drops what a changed rule, place or time correction made stale", async () => {
    const { pending, at } = fakePlugin("granted");
    writeGuestReminderRules([rule(), rule({ id: "f", type: "fajr" })]);
    show();
    await waitFor(() => expect(pending.size).toBe(27)); // Today's fajr has passed.
    act(() => writeGuestReminderRules([rule(), rule({ id: "f", type: "fajr", enabled: false })]));
    await waitFor(() => expect(pending.size).toBe(14));
    act(() => void writeStoredLocation(place({ adjust: { maghrib: 2 } })));
    await waitFor(() => expect(at()[0]).toBe("2027-02-20T11:50:00.000Z"));
    act(() => void writeStoredLocation(place({ tz: "Europe/London", country: "GB", lat: 51.51, lng: -0.13 })));
    await waitFor(() => expect(at()[0]).toBe("2027-02-20T17:48:00.000Z"));
    act(() => writeGuestReminderRules([]));
    await waitFor(() => expect(pending.size).toBe(0));
  });

  it("follows the language", async () => {
    const { pending } = fakePlugin("granted");
    writeGuestReminderRules([rule()]);
    const { rerender } = show("en");
    await waitFor(() => expect(pending.get(1)?.title).toBe("Iftar"));
    rerender(<WithIntl locale="bn"><NativeReminderSync /></WithIntl>);
    await waitFor(() => expect(pending.get(1)?.title).toBe("ইফতার"));
  });

  it("uses the account's rules when signed in, and keeps what is set when they cannot be read", async () => {
    const { pending, plugin } = fakePlugin("granted");
    auth.value = { user: { id: "u" }, loading: false, isGuest: false };
    actions.listReminderRulesAction.mockResolvedValue({ ok: true, data: [rule({ label: "My iftar" })] });
    show();
    await waitFor(() => expect(pending.get(1)?.title).toBe("My iftar"));
    actions.listReminderRulesAction.mockResolvedValue({ ok: false, error: "x" });
    await wake();
    await waitFor(() => expect(actions.listReminderRulesAction).toHaveBeenCalledTimes(2));
    expect(pending.size).toBe(14);
    expect(plugin.cancel).not.toHaveBeenCalled();
    actions.listReminderRulesAction.mockResolvedValue({ ok: true, data: [] });
    act(() => void window.dispatchEvent(new Event(REMINDER_RULES_EVENT)));
    await waitFor(() => expect(pending.size).toBe(0));
  });

  it("keeps what is set when no times can be loaded", async () => {
    const { plugin, pending } = fakePlugin("granted");
    pending.set(1, { id: 1, title: "", body: "", schedule: { at: new Date() } });
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    writeGuestReminderRules([rule()]);
    show();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(14));
    await act(async () => {});
    expect(pending.size).toBe(1);
    expect(plugin.cancel).not.toHaveBeenCalled();
  });

  it("offline, a rule change still covers the days known from before", async () => {
    const { pending } = fakePlugin("granted");
    writeGuestReminderRules([rule(), rule({ id: "i", type: "isha" })]);
    show();
    await waitFor(() => expect(pending.size).toBe(28));
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    act(() => writeGuestReminderRules([rule()]));
    await waitFor(() => expect(pending.size).toBe(14));
  });

  it("does not answer the Today screen's later requests with times loaded days before", async () => {
    const { pending } = fakePlugin("granted");
    writeGuestReminderRules([rule()]);
    show();
    await waitFor(() => expect(pending.size).toBe(14));
    expect(isFresh(shellUrls("2027-02-21").today)).toBe(true);
    expect(isFresh(shellUrls("2027-02-22").today)).toBe(false);
  });

  it("without a chosen place nothing is set (the zone's default city can be on another continent), and it asks for one", async () => {
    const { pending, plugin } = fakePlugin("granted");
    pending.set(1, { id: 1, title: "", body: "", schedule: { at: new Date() } });
    localStorage.removeItem("rp_location");
    auth.value = { user: { id: "u" }, loading: false, isGuest: false };
    actions.listReminderRulesAction.mockResolvedValue({ ok: true, data: [rule()] });
    show();
    await screen.findByRole("button", { name: "Choose a place" });
    await waitFor(() => expect(pending.size).toBe(0));
    expect(plugin.schedule).not.toHaveBeenCalled();
    act(() => void writeStoredLocation(place()));
    await waitFor(() => expect(pending.size).toBe(14));
    screen.getByText("Notifications are on");
  });

  it("a rule turned off is cancelled at once, also while the network hangs", async () => {
    const { pending } = fakePlugin("granted");
    writeGuestReminderRules([rule(), rule({ id: "i", type: "isha" })]);
    show();
    await waitFor(() => expect(pending.size).toBe(28));
    vi.setSystemTime(new Date("2027-02-20T14:30:00Z")); // The loaded times are old enough to be asked for again.
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    act(() => writeGuestReminderRules([rule({ type: "isha" })]));
    await waitFor(() => expect(new Set([...pending.values()].map((n) => n.title))).toEqual(new Set(["Isha"])));
    act(() => writeGuestReminderRules([rule({ enabled: false })]));
    await waitFor(() => expect(pending.size).toBe(0));
  });

  it("asks for the days ahead once in a few hours, and for nothing without an enabled reminder", async () => {
    const { pending, plugin } = fakePlugin("granted");
    writeGuestReminderRules([rule({ enabled: false }), rule({ id: "m", channels: ["email"] })]);
    show();
    await waitFor(() => expect(plugin.getPending).toHaveBeenCalled());
    expect(fetch).not.toHaveBeenCalled();
    act(() => writeGuestReminderRules([rule()]));
    await waitFor(() => expect(pending.size).toBe(14));
    expect(fetch).toHaveBeenCalledTimes(14);
    plugin.getPending.mockClear();
    await wake();
    await waitFor(() => expect(plugin.getPending).toHaveBeenCalled());
    expect(fetch).toHaveBeenCalledTimes(14);
    vi.setSystemTime(new Date("2027-02-20T14:30:00Z"));
    await wake();
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(26));
  });

  it("signing out leaves no reminders of this person on the phone", async () => {
    const { pending } = fakePlugin("granted");
    writeGuestReminderRules([rule()]);
    show();
    await waitFor(() => expect(pending.size).toBe(14));
    cleanup();
    await clearPersonalDeviceData();
    expect(pending.size).toBe(0);
  });

  it("never schedules (iOS would ask) before the person taps, then sets the reminders", async () => {
    const { plugin, pending } = fakePlugin("prompt");
    writeGuestReminderRules([rule()]);
    show();
    const button = await screen.findByRole("button", { name: "Turn on" });
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
    fireEvent.click(button);
    await screen.findByText("Notifications are on");
    await waitFor(() => expect(pending.size).toBe(14));
  });

  it("denied: says where to allow it, clears old reminders, and recovers when allowed in Settings", async () => {
    const { plugin, pending, state } = fakePlugin("prompt", "denied");
    pending.set(1, { id: 1, title: "", body: "", schedule: { at: new Date() } });
    writeGuestReminderRules([rule()]);
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Turn on" }));
    await screen.findByText(/Settings app/);
    expect(screen.queryByRole("button")).toBeNull();
    await waitFor(() => expect(pending.size).toBe(0));
    expect(plugin.schedule).not.toHaveBeenCalled();
    state.display = "granted";
    await wake();
    await screen.findByText("Notifications are on");
    await waitFor(() => expect(pending.size).toBe(14));
  });
});

describe("a browser or an older app without the plugin", () => {
  it.each([undefined, { Plugins: {} }])("renders and requests nothing (Capacitor: %o)", async (capacitor) => {
    vi.stubGlobal("Capacitor", capacitor);
    writeGuestReminderRules([rule()]);
    const { container } = render(<WithIntl locale="en"><NativeReminders /></WithIntl>);
    await act(async () => {});
    expect(container.innerHTML).toBe("");
    expect(fetch).not.toHaveBeenCalled();
  });
});
