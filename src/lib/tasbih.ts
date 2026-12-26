// The tasbih counter's rules. One entry per local day, kept on this device (rp_tasbih_state_v1_<date>).
import { shiftISO } from "@/lib/local-day";

export const TASBIH_PREFIX = "rp_tasbih_state_v1";
export const TASBIH_VIBRATE_KEY = "rp_tasbih_vibrate";
/** A string of 33 beads; a smaller target gets exactly as many beads as counts. */
const MAX_BEADS = 33;

export interface TasbihState {
  /** Counts since the last reset; goes on past the target, one round after another. */
  count: number;
  target: number;
  autoEnabled: boolean;
  /** The day's total and rounds: a reset leaves them alone. */
  totalIncrements: number;
  completedCycles: number;
}

export const EMPTY_TASBIH: TasbihState = { count: 0, target: 33, autoEnabled: false, totalIncrements: 0, completedCycles: 0 };

/** Storage can be corrupt or hand-edited: every field falls back on its own. */
export function parseTasbih(raw: string | null): TasbihState {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<TasbihState> | null;
    if (!v || typeof v !== "object") return EMPTY_TASBIH;
    const whole = (n: unknown, min: number, fallback: number) =>
      typeof n === "number" && Number.isFinite(n) && n >= min ? Math.floor(n) : fallback;
    return {
      count: whole(v.count, 0, 0),
      target: whole(v.target, 1, 33),
      autoEnabled: Boolean(v.autoEnabled),
      totalIncrements: whole(v.totalIncrements, 0, 0),
      completedCycles: whole(v.completedCycles, 0, 0),
    };
  } catch {
    return EMPTY_TASBIH;
  }
}

export const isRoundDone = ({ count, target }: TasbihState) => count > 0 && count % target === 0;

export function addOne(s: TasbihState): TasbihState {
  const next = { ...s, count: s.count + 1, totalIncrements: s.totalIncrements + 1 };
  // Auto count rests at the end of each round.
  return isRoundDone(next) ? { ...next, completedCycles: s.completedCycles + 1, autoEnabled: false } : next;
}

/** Takes one count back, with the round it had finished. */
export function takeOneBack(s: TasbihState): TasbihState {
  if (s.count === 0) return s;
  return {
    ...s,
    count: s.count - 1,
    totalIncrements: Math.max(0, s.totalIncrements - 1),
    completedCycles: Math.max(0, s.completedCycles - (isRoundDone(s) ? 1 : 0)),
  };
}

/** The ring: how many beads, and how many of them this round has passed. A finished round shows all of them. */
export function beads(s: TasbihState): { total: number; filled: number } {
  const total = Math.min(MAX_BEADS, s.target);
  const inRound = isRoundDone(s) ? s.target : s.count % s.target;
  return { total, filled: Math.floor((inRound / s.target) * total) };
}

/** Counted in the seven days before `todayISO`, today not included. */
export function lastWeekTotal(todayISO: string): number {
  let total = 0;
  for (let i = 1; i <= 7; i += 1) {
    try {
      total += parseTasbih(localStorage.getItem(`${TASBIH_PREFIX}_${shiftISO(todayISO, -i)}`)).totalIncrements;
    } catch {
      return total; // storage blocked
    }
  }
  return total;
}
