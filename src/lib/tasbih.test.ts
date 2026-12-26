import { describe, expect, it } from "vitest";
import { EMPTY_TASBIH, addOne, beads, parseTasbih, takeOneBack, type TasbihState } from "./tasbih";

const times = (n: number, s: TasbihState) => Array.from({ length: n }).reduce<TasbihState>(addOne, s);

describe("tasbih rules", () => {
  it("counts every round, not only the first", () => {
    const s = times(66, EMPTY_TASBIH);
    expect(s).toMatchObject({ count: 66, totalIncrements: 66, completedCycles: 2 });
    expect(beads(s)).toEqual({ total: 33, filled: 33 });
    expect(beads(addOne(s)).filled).toBe(1);
  });
  it("auto count rests at the end of a round", () => {
    expect(times(33, { ...EMPTY_TASBIH, autoEnabled: true }).autoEnabled).toBe(false);
    expect(times(32, { ...EMPTY_TASBIH, autoEnabled: true }).autoEnabled).toBe(true);
  });
  it("taking one back also takes back the round it finished, and never goes below zero", () => {
    expect(takeOneBack(times(33, EMPTY_TASBIH))).toEqual(times(32, EMPTY_TASBIH));
    expect(takeOneBack(EMPTY_TASBIH)).toBe(EMPTY_TASBIH);
  });
  it("fills the ring in proportion to a large target, and only at the end completely", () => {
    const hundred = { ...EMPTY_TASBIH, target: 100 };
    expect(beads({ ...hundred, count: 50 })).toEqual({ total: 33, filled: 16 });
    expect(beads({ ...hundred, count: 99 }).filled).toBe(32);
    expect(beads({ ...EMPTY_TASBIH, target: 7, count: 3 })).toEqual({ total: 7, filled: 3 });
  });
  it("keeps counts stored by earlier versions and survives bad storage", () => {
    const old = { count: 34, target: 33, autoEnabled: false, totalIncrements: 40, completedCycles: 1 };
    expect(parseTasbih(JSON.stringify(old))).toEqual(old);
    expect(parseTasbih("{broken")).toEqual(EMPTY_TASBIH);
    expect(parseTasbih('{"count":-1,"target":0.5,"totalIncrements":5}')).toEqual({ ...EMPTY_TASBIH, totalIncrements: 5 });
  });
});
