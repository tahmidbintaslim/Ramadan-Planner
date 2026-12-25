// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { PAUSE_KEY, parsePause, pausedDates, setPausedDate, togglePause, writePause, type Pause } from "./pause";
import { personalStorageKeys } from "./sign-out-cleanup";

it("reads anything invalid as off and keeps the count between 0 and 999", () => {
  for (const raw of [null, "null", "{broken", "[]", '{"paused":"yes","fasts":"3"}', '{"fasts":-2}']) {
    expect(parsePause(raw)).toEqual({ paused: false, fasts: 0 });
  }
  writePause({ paused: true, fasts: 5000 });
  expect(parsePause(localStorage.getItem(PAUSE_KEY))).toEqual({ paused: true, fasts: 999 });
});

it("is removed on sign-out", () => {
  expect(personalStorageKeys([PAUSE_KEY])).toEqual([PAUSE_KEY]);
});

describe("paused dates", () => {
  const off: Pause = { paused: false, fasts: 2 };

  it("a pause covers its days up to the day before it ends", () => {
    const on = togglePause(off, "2027-02-27");
    expect([...pausedDates(on, "2027-03-01")].sort()).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
    const ended = togglePause(on, "2027-03-02");
    expect(ended).toEqual({ paused: false, fasts: 2, days: ["2027-02-27", "2027-02-28", "2027-03-01"] });
    // Off again on the same day (a mistaken tap) leaves no rest day, and earlier ones stay.
    expect(togglePause(togglePause(ended, "2027-03-05"), "2027-03-05").days).toEqual(ended.days);
  });

  it("a pause without a start date counts for today only", () => {
    expect([...pausedDates({ paused: true, fasts: 0 }, "2027-03-01")]).toEqual(["2027-03-01"]);
  });

  it("marks and unmarks one past date, also inside a running pause", () => {
    expect(setPausedDate(off, "2027-02-20", true, "2027-03-01").days).toEqual(["2027-02-20"]);
    const running = setPausedDate({ paused: true, fasts: 0, since: "2027-02-26" }, "2027-02-27", false, "2027-03-01");
    expect([...pausedDates(running, "2027-03-01")].sort()).toEqual(["2027-02-26", "2027-02-28", "2027-03-01"]);
    expect(running.paused).toBe(true);
  });

  it("survives storage, and drops invalid dates", () => {
    writePause({ ...off, days: ["2027-02-20", "x"] });
    expect(parsePause(localStorage.getItem(PAUSE_KEY)).days).toEqual(["2027-02-20"]);
  });
});
