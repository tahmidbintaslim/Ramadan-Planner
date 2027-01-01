// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReminderRuleDTO } from "@/actions/planner";

const auth = vi.hoisted(() => ({ value: {} as object }));
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => auth.value }));
const t = vi.hoisted(() => (key: string) => key);
vi.mock("@/i18n/use-intl", () => ({ useTranslations: () => t, useLocale: () => "en" }));
const list = vi.hoisted(() => vi.fn());
vi.mock("@/actions/planner", () => ({ listReminderRulesAction: list }));
const guest = vi.hoisted(() => ({ data: [] as unknown[] }));
vi.mock("@/lib/guest-reminders", () => ({ useGuestReminderRules: () => guest }));
vi.mock("@/hooks/use-shell-day", () => ({ shellUrls: (day = "today") => ({ today: `/api/timings?date=${day}` }) }));
const cache = vi.hoisted(() => ({ fetchCached: vi.fn(), peekCached: vi.fn() }));
vi.mock("@/lib/data-cache", () => ({ ...cache, useCached: () => ({}) }));
const native = vi.hoisted(() => ({
  hasNativeReminders: vi.fn(),
  nativePermission: vi.fn(),
  openNativeReminders: vi.fn(),
  refreshNativePermission: vi.fn(),
  replaceNativeReminders: vi.fn(),
  requestNativePermission: vi.fn(),
  PERMISSION_EVENT: "rp-notification-permission",
}));
vi.mock("@/lib/native-reminders", () => native);

vi.mock("@/lib/user-location", async (original) => ({ ...(await original<object>()), readStoredLocation: () => place.value }));
const place = vi.hoisted(() => ({ value: null as object | null }));

import { useNativeReminders } from "./use-native-reminders";

const rule: ReminderRuleDTO = { id: "r", type: "tahajjud", label: "Wake up", offsetMinutes: 0, channels: ["push"], enabled: true };
const times = { prayerTimes: { sehri: "04:57", iftar: "17:58", fajr: "05:02", dhuhr: "12:14", asr: "16:18", maghrib: "17:58", isha: "19:12" } };
const guestAuth = { user: null, isGuest: true, loading: false };
const memberAuth = { user: { id: "u1" }, isGuest: false, loading: false };
const Probe = () => (useNativeReminders(), null);
const settle = () => act(() => new Promise((r) => setTimeout(r, 30)));

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  place.value = { tz: "Asia/Dhaka" };
  native.hasNativeReminders.mockReturnValue(true);
  native.nativePermission.mockReturnValue("granted");
  native.refreshNativePermission.mockResolvedValue("granted");
  native.replaceNativeReminders.mockResolvedValue(undefined);
  cache.fetchCached.mockResolvedValue(times);
  guest.data = [rule];
  auth.value = guestAuth;
});
afterEach(() => {
  cleanup();
  document.cookie = "__client_uat=0";
});

it("does nothing on the website", async () => {
  native.hasNativeReminders.mockReturnValue(false);
  render(<Probe />);
  await settle();
  expect(cache.fetchCached).not.toHaveBeenCalled();
  expect(native.replaceNativeReminders).not.toHaveBeenCalled();
});

it("no place chosen yet: nothing is scheduled for the default city", async () => {
  place.value = null;
  render(<Probe />);
  await settle();
  expect(native.replaceNativeReminders).not.toHaveBeenCalled();
});

it("offline with fewer days than the phone has: its list stays, but a changed rule still counts", async () => {
  const { unmount } = render(<Probe />);
  await waitFor(() => expect(localStorage.getItem("rp_native_list")).not.toBeNull());
  unmount();
  native.replaceNativeReminders.mockClear();
  cache.fetchCached.mockRejectedValue(new Error("offline"));
  const saved = new Set<string>(); // the first two days asked for
  cache.peekCached.mockImplementation((url: string) => (saved.size < 2 && saved.add(url), saved.has(url) ? times : undefined));
  const again = render(<Probe />);
  await settle();
  expect(native.replaceNativeReminders).not.toHaveBeenCalled();
  again.unmount();
  guest.data = [{ ...rule, label: "New" }];
  render(<Probe />);
  await waitFor(() => expect(native.replaceNativeReminders).toHaveBeenCalled());
});

it("a reminder due in a moment rings before the list is replaced", async () => {
  vi.useFakeTimers({ now: new Date("2027-02-19T20:59:55Z") }); // 02:59:55 in Dhaka, tahajjud at 03:00
  try {
    render(<Probe />);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(native.replaceNativeReminders).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(native.replaceNativeReminders).toHaveBeenCalledOnce();
    expect(native.replaceNativeReminders.mock.lastCall![0]).toHaveLength(6);
  } finally {
    vi.useRealTimers();
  }
});

it("signed in: the account's rules, read again after a change", async () => {
  auth.value = memberAuth;
  guest.data = [];
  list.mockResolvedValue({ ok: true, data: [rule] });
  render(<Probe />);
  await waitFor(() => expect(native.replaceNativeReminders).toHaveBeenCalled());
  const first = native.replaceNativeReminders.mock.lastCall![0];
  expect(first.length).toBeGreaterThanOrEqual(6);
  expect(first[0]).toMatchObject({ title: "Wake up", body: "localNotificationBody" });

  list.mockResolvedValue({ ok: true, data: [{ ...rule, enabled: false }] });
  act(() => void window.dispatchEvent(new Event("rp-tracker-updated")));
  await waitFor(() => expect(native.replaceNativeReminders).toHaveBeenLastCalledWith([]));
});

it("two quick changes: the answer to the last one counts, also when it comes first", async () => {
  auth.value = memberAuth;
  list.mockResolvedValue({ ok: true, data: [rule] });
  render(<Probe />);
  await waitFor(() => expect(native.replaceNativeReminders).toHaveBeenCalled());
  await settle();
  let slow: (answer: object) => void = () => {};
  list.mockReturnValueOnce(new Promise((r) => (slow = r))).mockResolvedValueOnce({ ok: true, data: [] });
  act(() => void window.dispatchEvent(new Event("rp-tracker-updated")));
  act(() => void window.dispatchEvent(new Event("rp-tracker-updated")));
  await waitFor(() => expect(native.replaceNativeReminders).toHaveBeenLastCalledWith([]));
  await act(async () => slow({ ok: true, data: [rule] }));
  await settle();
  expect(native.replaceNativeReminders).toHaveBeenLastCalledWith([]);
});

it("signed in but the rules cannot be read: the phone keeps its list", async () => {
  auth.value = memberAuth;
  list.mockRejectedValue(new Error("offline"));
  render(<Probe />);
  await settle();
  expect(native.replaceNativeReminders).not.toHaveBeenCalled();
});

it("a saved page that says guest while a session exists does not clear the list", async () => {
  document.cookie = "__client_uat=1790000000";
  guest.data = [];
  render(<Probe />);
  await settle();
  expect(native.replaceNativeReminders).not.toHaveBeenCalled();
});

it("offline: uses the days on the device, and with none keeps the old list", async () => {
  cache.fetchCached.mockRejectedValue(new Error("offline"));
  const { unmount } = render(<Probe />);
  await settle();
  expect(native.replaceNativeReminders).not.toHaveBeenCalled();
  unmount();
  cache.peekCached.mockReturnValue(times);
  render(<Probe />);
  await waitFor(() => expect(native.replaceNativeReminders).toHaveBeenCalled());
});
