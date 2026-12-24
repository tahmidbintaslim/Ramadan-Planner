// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { KHATAM_KEY, khatamPlan, parseKhatam, resetKhatam, toggleJuz, type Khatam } from "./khatam";

const TODAY = "2027-02-20";
const stored = () => parseKhatam(localStorage.getItem(KHATAM_KEY));
const first = (n: number, date = "2027-02-10"): Khatam => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, date]));

beforeEach(() => localStorage.clear());

describe("khatam marks", () => {
  it("marks, clears and resets", () => {
    toggleJuz(1, TODAY);
    toggleJuz(30, TODAY);
    expect(stored()).toEqual({ 1: TODAY, 30: TODAY });
    toggleJuz(1, TODAY);
    expect(stored()).toEqual({ 30: TODAY });
    resetKhatam();
    expect(stored()).toEqual({});
  });

  it("drops invalid entries and survives corrupt storage", () => {
    expect(parseKhatam('{"0":"x","5":"2027-02-10","31":"x","7":3}')).toEqual({ 5: "2027-02-10" });
    for (const raw of ["{broken", "[1]", "null", null]) expect(parseKhatam(raw)).toEqual({});
  });
});

describe("khatam plan", () => {
  it("has no daily target outside Ramadan", () => {
    expect(khatamPlan(first(3), null, TODAY)).toEqual({ done: 3, next: 4, today: null });
  });

  it("spreads what is left over the days to the 29th", () => {
    expect(khatamPlan({}, 1, TODAY).today).toBe(2); // 30 in 29 days
    expect(khatamPlan(first(10), 10, TODAY).today).toBe(1); // 20 in 20 days
    expect(khatamPlan(first(5), 20, TODAY).today).toBe(3); // 25 in 10 days: behind, so more a day
    expect(khatamPlan(first(28), 30, TODAY).today).toBe(2); // day 30: all that is left
  });

  it("counts today's juz towards today's share, not against tomorrow's", () => {
    const one = { ...first(5), 6: TODAY };
    expect(khatamPlan(one, 20, TODAY).today).toBe(2);
    expect(khatamPlan({ ...one, 7: TODAY, 8: TODAY }, 20, TODAY).today).toBe(0);
  });

  it("points to the first gap and ends at 30", () => {
    expect(khatamPlan({ 1: TODAY, 3: TODAY }, 5, TODAY).next).toBe(2);
    expect(khatamPlan(first(30), 29, TODAY)).toEqual({ done: 30, next: null, today: 0 });
  });
});
