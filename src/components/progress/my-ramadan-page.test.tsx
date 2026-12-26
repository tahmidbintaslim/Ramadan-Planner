// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import type { RamadanSeason } from "@/lib/ramadan-month";
import { writeGuestDay, readGuestDay, EMPTY_DAY } from "@/lib/day-records";
import { setFast, parseFasts, FASTS_KEY } from "@/lib/fasts";
import { PAUSE_KEY, parsePause } from "@/lib/pause";
import { KHATAM_KEY } from "@/lib/khatam";

const MONTH = { year: 1448, startISO: "2027-02-09", days: 30 };
const state = vi.hoisted(() => ({
  season: null as unknown,
  today: "2027-02-20",
  guest: true,
  logs: vi.fn(),
  save: vi.fn(),
}));

vi.mock("@/components/shared/link", () => ({
  Link: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("@/hooks/use-local-day", async (original) => ({ ...(await original<object>()), useLocalTodayISO: () => state.today }));
vi.mock("@/hooks/use-shell-day", async (original) => ({
  ...(await original<object>()),
  useRamadanSeason: () => state.season,
  useRamadanDay: () => (state.season as RamadanSeason).day,
}));
vi.mock("@/components/plan/use-plan-context", async (original) => ({
  ...(await original<object>()),
  usePlanTimetable: () => ({ timetable: null }),
}));
vi.mock("@/components/providers/auth-provider", () => ({
  useAuth: () => ({ user: state.guest ? null : { id: "u1" }, loading: false, isGuest: state.guest }),
}));
vi.mock("@/actions/planner", () => ({
  listPrayerGoalsAction: async () => ({ ok: true, data: [] }),
  listPlanTasksAction: async () => ({ ok: true, data: [] }),
  getDailyLogAction: async () => ({ ok: true, data: null }),
  listRamadanLogsAction: state.logs,
  saveDailyLogAction: state.save,
}));

import { MyRamadanPage } from "./my-ramadan-page";

const during = (day: number): RamadanSeason => ({ phase: "during", month: MONTH, day, daysLeft: null });
const show = () =>
  render(
    <WithIntl locale="en">
      <MyRamadanPage />
    </WithIntl>,
  );
const cell = (day: number) => document.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)!;
const stat = (key: string) => document.querySelector(`[data-stat="${key}"] dd`)?.textContent;

beforeEach(() => {
  localStorage.clear();
  state.season = during(12);
  state.today = "2027-02-20";
  state.guest = true;
  state.logs.mockReset();
  state.save.mockReset();
});
afterEach(cleanup);

describe("MyRamadanPage during Ramadan", () => {
  it("counts what the device recorded and says each day in words", () => {
    writeGuestDay("2027-02-10", { prayers: { fajr: true, isha: true }, amal: ["Dhikr"] });
    setFast("2027-02-10", true);
    show();
    expect(cell(2)).toHaveAccessibleName(/2 of the 5 prayers, Fast kept, 1 amal$/);
    expect(cell(3)).toHaveAccessibleName(/nothing noted$/);
    expect(cell(12)).toHaveAttribute("aria-current", "date");
    expect(cell(13)).toBeDisabled();
    expect(stat("prayers")).toBe("2");
    expect(stat("fasts")).toBe("1");
    expect(stat("amal")).toBe("1");
    expect(stat("journalDays")).toBeUndefined();
    expect(screen.queryByTestId("recap")).toBeNull();
  });

  it("counts only the juz finished in this Ramadan", () => {
    localStorage.setItem(KHATAM_KEY, JSON.stringify({ 1: "2026-03-01", 2: "2027-02-10", 3: "2027-02-20" }));
    show();
    expect(stat("juz")).toBe("2");
  });

  it("fills in a missed prayer and fast of a past day", async () => {
    show();
    fireEvent.click(cell(4));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Fajr" }));
    await waitFor(() => expect(readGuestDay("2027-02-12").prayers.fajr).toBe(true));
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Fast kept" }));
    expect(parseFasts(localStorage.getItem(FASTS_KEY))).toEqual(["2027-02-12"]);
    expect(stat("prayers")).toBe("1");
  });

  it("shows a rest day neutrally", async () => {
    show();
    fireEvent.click(cell(5));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("switch"));
    expect(parsePause(localStorage.getItem(PAUSE_KEY)).days).toEqual(["2027-02-13"]);
    expect(cell(5)).toHaveAccessibleName(/Rest day$/);
    expect(within(sheet).queryByRole("checkbox", { name: "Fajr" })).toBeNull();
  });

  it("opens the recap in the last three days, with nothing on the picture until it is chosen", () => {
    state.season = during(28);
    state.today = "2027-03-08";
    writeGuestDay("2027-02-10", { prayers: { fajr: true } });
    show();
    expect(screen.getByTestId("recap")).toHaveTextContent("Your Ramadan 1448");
    expect(screen.getByTestId("share-recap")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Prayers" }));
    expect(screen.getByTestId("share-recap")).toBeEnabled();
  });

  it("keeps the reflection as the last day's journal, without losing the dua there", async () => {
    state.season = { phase: "after", month: MONTH, day: null, daysLeft: null };
    state.today = "2027-03-20";
    writeGuestDay("2027-03-10", { journal: { ...EMPTY_DAY.journal, myDua: "dua" } });
    show();
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "Calm mornings" } });
    fireEvent.blur(box);
    await waitFor(() => expect(readGuestDay("2027-03-10").journal).toMatchObject({ reflection: "Calm mornings", myDua: "dua" }));
  });
});

describe("MyRamadanPage signed in", () => {
  beforeEach(() => {
    state.guest = false;
    state.logs.mockResolvedValue({
      ok: true,
      data: [{ day: 2, prayers: { fajr: true }, quran: EMPTY_DAY.quran, checklist: [], journal: EMPTY_DAY.journal }],
    });
  });

  it("puts a tick back and says so when the save fails", async () => {
    state.save.mockResolvedValue({ ok: false, error: "x" });
    show();
    await waitFor(() => expect(stat("prayers")).toBe("1"));
    fireEvent.click(cell(4));
    const sheet = await screen.findByRole("dialog");
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Asr" }));
    expect(await within(sheet).findByRole("alert")).toBeInTheDocument();
    expect(state.save).toHaveBeenCalledWith(expect.objectContaining({ day: 4, logDate: "2027-02-12", prayers: { asr: true } }));
    expect(within(sheet).getByRole("checkbox", { name: "Asr" })).toHaveAttribute("aria-checked", "false");
  });

  it("offers a retry when the logs cannot be loaded", async () => {
    state.logs.mockResolvedValueOnce({ ok: false, error: "x" });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(cell(2)).toBeInTheDocument());
  });
});

describe("MyRamadanPage before Ramadan", () => {
  it("shows the days left and what to prepare instead of an empty grid", () => {
    state.season = { phase: "before", month: MONTH, day: null, daysLeft: 20 };
    state.today = "2027-01-20";
    show();
    expect(screen.getByTestId("days-left")).toHaveTextContent("20 days until Ramadan");
    expect(screen.getByRole("link", { name: /Your amal list/ })).toHaveAttribute("href", "/plan");
    expect(screen.queryByTestId("day-grid")).toBeNull();
    expect(screen.queryByTestId("last-ramadan")).toBeNull();
  });

  it("shows a guest last Ramadan only while the device still has all of it", () => {
    state.season = { phase: "before", month: MONTH, day: null, daysLeft: 20 };
    localStorage.setItem("rp_salah_2026-03-15", JSON.stringify({ fajr: true }));
    state.today = "2026-06-10"; // within 120 days of roza 1
    show();
    expect(screen.getByTestId("last-ramadan")).toBeInTheDocument();
    cleanup();
    state.today = "2026-07-05"; // its first days are no longer kept: the totals would be too low
    show();
    expect(screen.queryByTestId("last-ramadan")).toBeNull();
  });
});
