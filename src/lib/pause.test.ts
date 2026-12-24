// @vitest-environment jsdom
import { expect, it } from "vitest";
import { PAUSE_KEY, parsePause, writePause } from "./pause";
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
