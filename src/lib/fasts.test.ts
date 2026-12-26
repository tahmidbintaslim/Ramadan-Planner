// @vitest-environment jsdom
import { expect, it } from "vitest";
import { FASTS_KEY, parseFasts, setFast } from "./fasts";
import { personalStorageKeys } from "./sign-out-cleanup";

it("marks a date once, unmarks it, and ignores anything invalid", () => {
  setFast("2027-02-10", true);
  setFast("2027-02-09", true);
  setFast("2027-02-10", true);
  expect(parseFasts(localStorage.getItem(FASTS_KEY))).toEqual(["2027-02-09", "2027-02-10"]);
  setFast("2027-02-10", false);
  expect(parseFasts(localStorage.getItem(FASTS_KEY))).toEqual(["2027-02-09"]);
  for (const raw of [null, "{", "{}", '[1,"x"]']) expect(parseFasts(raw)).toEqual([]);
});

it("is removed on sign-out", () => {
  expect(personalStorageKeys([FASTS_KEY, "rp_amal_2027-02-10"])).toEqual([FASTS_KEY, "rp_amal_2027-02-10"]);
});
