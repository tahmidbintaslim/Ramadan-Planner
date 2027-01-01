// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { toggleJuz } from "@/lib/khatam";
import { useQuranProgress } from "./use-plan-context";

beforeEach(() => localStorage.clear());

it("counts the khatam's finished juz and names the first unfinished one; the old tracker's last para only without marks", () => {
  localStorage.setItem("rp_quran_last_read_v1", JSON.stringify({ para: "12" }));
  const { result } = renderHook(() => useQuranProgress());
  expect(result.current).toMatchObject({ para: 12, next: 13 });
  act(() => [1, 3].forEach((juz) => toggleJuz(juz, "2027-02-10")));
  expect(result.current).toMatchObject({ para: 2, next: 2 });
  act(() => Array.from({ length: 30 }, (_, i) => i + 1).filter((j) => j !== 1 && j !== 3).forEach((juz) => toggleJuz(juz, "2027-02-10")));
  expect(result.current).toMatchObject({ para: 30, next: 30 });
});
