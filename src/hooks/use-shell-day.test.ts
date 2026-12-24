import { expect, it } from "vitest";
import { hijriLabel } from "./use-shell-day";

const status = { hijriDay: "08", hijriMonth: 9, hijriMonthName: "Ramaḍān", hijriYear: "1448" };

it("writes the Hijri date in the UI language", () => {
  expect(hijriLabel(status, "bn")).toBe("৮ রমজান ১৪৪৮");
  expect(hijriLabel(status, "en")).toBe("8 Ramadan 1448");
});

it("is null while loading or when the source cannot tell the date", () => {
  expect(hijriLabel(null, "bn")).toBeNull();
  expect(hijriLabel({ ...status, hijriDay: "?" }, "bn")).toBeNull();
  expect(hijriLabel({ ...status, hijriYear: "?" }, "en")).toBeNull();
});
