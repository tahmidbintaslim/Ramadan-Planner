"use client";

import { track } from "@/lib/track";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Input, fieldClass } from "@/components/ui/input";
import { Chip } from "@/components/ui/chip";
import { formatLocalizedNumber, parseLocalizedNumber } from "@/lib/locale-number";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DIVIDER } from "@/components/settings/location-prayer-card";
import { pruneLocalHistory } from "@/lib/local-history";
import { migrateUtcDayKey } from "@/lib/local-day";
import {
  EMPTY_TASBIH,
  TASBIH_PREFIX,
  TASBIH_VIBRATE_KEY,
  addOne,
  beads,
  isRoundDone,
  lastWeekTotal,
  parseTasbih,
  takeOneBack,
  type TasbihState,
} from "@/lib/tasbih";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useStoredChoice } from "@/hooks/use-stored-choice";
import { BeadRing } from "./bead-ring";

const TASBIH_PRESETS = [33, 99, 100];
const subscribeNoop = () => () => {};

function readTasbihState(key: string): TasbihState {
  try {
    // Today's count may still sit under the old UTC-date key (one-time copy).
    migrateUtcDayKey(key);
    return parseTasbih(localStorage.getItem(key));
  } catch {
    return EMPTY_TASBIH;
  }
}

export function TasbihContent() {
  const tNav = useTranslations("nav");
  const tLanding = useTranslations("landing");
  const tTasbih = useTranslations("tasbih");
  const locale = useLocale();
  // The local day (live): at local midnight the counter switches to the new day's entry.
  const today = useLocalTodayISO();
  const todayKey = `${TASBIH_PREFIX}_${today}`;
  // The stored count is read only after hydration (the server has none): reading it in the first render made the
  // server's 0 and the client's saved count differ (React #418).
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const storageKey = mounted ? todayKey : null;
  /** The key the state was loaded from: it is only ever written back under this key. */
  const [loadedKey, setLoadedKey] = useState<string | null>(storageKey);
  const [state, setState] = useState<TasbihState>(() => (storageKey ? readTasbihState(storageKey) : EMPTY_TASBIH));
  const [targetInput, setTargetInput] = useState(() => formatLocalizedNumber(state.target, locale));
  const [targetInvalid, setTargetInvalid] = useState(false);
  /** The state before the last reset, so Undo can bring it back; gone with the next count. */
  const [beforeReset, setBeforeReset] = useState<TasbihState | null>(null);
  const [vibrate, setVibrate] = useStoredChoice(TASBIH_VIBRATE_KEY, ["1", "0"], "1");

  // A new day: load its entry during this render (yesterday's count is never written under today's key).
  if (loadedKey !== storageKey) {
    const next = storageKey ? readTasbihState(storageKey) : EMPTY_TASBIH;
    setLoadedKey(storageKey);
    setState(next);
    setTargetInput(formatLocalizedNumber(next.target, locale));
    setBeforeReset(null);
  }

  useEffect(() => {
    pruneLocalHistory(TASBIH_PREFIX);
  }, [todayKey]);

  useEffect(() => {
    if (!storageKey || loadedKey !== storageKey) return;
    try {
      localStorage.setItem(todayKey, JSON.stringify(state));
    } catch {
      // Best effort only
    }
  }, [loadedKey, state, storageKey, todayKey]);

  const { count, target, autoEnabled } = state;
  const reached = isRoundDone(state);
  const weekTotal = useMemo(() => (storageKey ? lastWeekTotal(today) : 0), [storageKey, today]);
  // iPhones have no vibration for web pages: no switch that does nothing.
  const canVibrate = mounted && typeof navigator.vibrate === "function";

  useEffect(() => {
    if (!autoEnabled) return;
    const timer = setInterval(() => setState((s) => (s.autoEnabled ? addOne(s) : s)), 1000);
    return () => clearInterval(timer);
  }, [autoEnabled]);

  const countOne = () => {
    const next = addOne(state);
    setState(next);
    setBeforeReset(null);
    if (isRoundDone(next)) track("tasbih_round");
    // A longer buzz at the end of a round, to count without looking.
    if (canVibrate && vibrate === "1") navigator.vibrate(isRoundDone(next) ? [60, 60, 120] : 12);
  };

  const setTarget = (next: number) => {
    setState((s) => ({ ...s, target: next }));
    setTargetInput(formatLocalizedNumber(next, locale));
    setTargetInvalid(false);
  };

  const applyTargetInput = () => {
    // Either digit set ("৩৩" or "33").
    const parsed = parseLocalizedNumber(targetInput);
    // A target below one (e.g. 0.5) would floor to 0 and auto count would never stop.
    if (parsed === null || parsed < 1) {
      setTargetInvalid(true);
      return;
    }
    setTarget(Math.floor(parsed));
  };

  const reset = () => {
    setBeforeReset(state);
    setState((s) => ({ ...s, count: 0, autoEnabled: false }));
  };

  const undo = () => {
    // The target may have been changed since the reset: only the count comes back.
    setState((s) => (beforeReset ? { ...s, count: beforeReset.count } : takeOneBack(s)));
    setBeforeReset(null);
  };

  const num = (n: number) => formatLocalizedNumber(n, locale);
  const ring = beads(state);
  const round = Math.floor((reached ? count - 1 : count) / target) + 1;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{tNav("tasbih")}</h1>
        <p className="rp-small text-rp-muted">{tLanding("featureTasbihDesc")}</p>
      </div>

      {/* Target presets above the counter (Figma page 12, D8). */}
      <div role="group" aria-label={tTasbih("targetTitle")} className="flex flex-wrap gap-2">
        {TASBIH_PRESETS.map((preset) => (
          <Chip
            key={preset}
            selected={target === preset}
            className="h-11 min-w-14"
            onClick={() => setTarget(preset)}
          >
            {num(preset)}
          </Chip>
        ))}
      </div>

      {/* The whole card counts: one big target for the thumb, no aiming at a small button. */}
      <button
        type="button"
        onClick={countOne}
        aria-label={tTasbih("tapToCount", { count: num(count), target: num(target) })}
        data-testid="tasbih-counter"
        className="rp-pressable flex w-full touch-manipulation select-none flex-col items-center gap-3 rounded-rp-xl bg-rp-surface px-4 py-6 text-center shadow-rp-soft outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
      >
        <span className="relative flex aspect-square w-full max-w-[300px] flex-col items-center justify-center gap-1">
          <BeadRing {...ring} />
          <span className="rp-overline text-rp-muted">{tTasbih("currentCount")}</span>
          <span className="rp-display-l tabular-nums text-rp-accent">
            {num(count)}
          </span>
          <span className="rp-small max-w-[60%] text-rp-muted">
            {tTasbih("targetLabel", { target: num(target) })} · {tTasbih("round", { n: num(round) })}
          </span>
        </span>
        {/* Keeps its line, so the card does not jump under the thumb when a round ends. */}
        <span className={cn("rp-row", reached ? "text-rp-accent" : "font-normal text-rp-muted")}>
          {reached ? tTasbih("targetReached") : tTasbih("tapHint")}
        </span>
      </button>

      {/* Outside the button, whose children have no roles of their own; only a finished round, not each count. */}
      <p role="status" className="sr-only">
        {reached ? tTasbih("targetReached") : ""}
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="soft" disabled={count === 0 && !beforeReset} onClick={undo}>
          <Undo2 aria-hidden />
          {beforeReset ? tTasbih("undoReset") : tTasbih("undo")}
        </Button>
        <Button type="button" variant="quiet" disabled={count === 0} onClick={reset}>
          <RotateCcw aria-hidden />
          {tTasbih("reset")}
        </Button>
      </div>

      <section aria-labelledby="tasbih-settings" className="space-y-2">
        <h2 id="tasbih-settings" className="rp-caption px-4 text-rp-muted">
          {tTasbih("targetTitle")}
        </h2>
        <ul className="overflow-hidden rounded-rp-md bg-rp-surface">
          <li className={cn(DIVIDER, "flex flex-wrap items-center gap-3 px-4 py-2")}>
            <label htmlFor="tasbih-target" className="rp-row basis-full text-rp-ink sm:basis-auto sm:flex-1">
              {tTasbih("setCustomTarget")}
            </label>
            <Input
              id="tasbih-target"
              inputMode="numeric"
              autoComplete="off"
              value={targetInput}
              onChange={(e) => {
                setTargetInput(e.target.value);
                setTargetInvalid(false);
              }}
              aria-invalid={targetInvalid || undefined}
              aria-describedby={targetInvalid ? "tasbih-target-error" : undefined}
              className={cn(fieldClass, "h-11 min-w-24 flex-1 text-end sm:w-24 sm:flex-none")}
            />
            <Button type="button" variant="soft" onClick={applyTargetInput}>
              {tTasbih("applyTarget")}
            </Button>
            {targetInvalid ? (
              <p id="tasbih-target-error" role="alert" className="rp-small basis-full text-destructive">
                {tTasbih("targetInvalid")}
              </p>
            ) : null}
          </li>
          <li className={cn(DIVIDER, "flex items-center gap-3 px-4 py-2")}>
            <span className="min-w-0 flex-1">
              <span className="rp-row block text-rp-ink">{tTasbih("autoCount")}</span>
              <span className="rp-caption block text-rp-muted">{tTasbih("autoCountHint")}</span>
            </span>
            <Switch
              checked={autoEnabled}
              onCheckedChange={(on) => {
                setState((s) => ({ ...s, autoEnabled: on }));
                setBeforeReset(null);
              }}
              aria-label={tTasbih("autoCount")}
            />
          </li>
          {canVibrate ? (
            <li className={cn(DIVIDER, "flex items-center gap-3 px-4 py-2")}>
              <span className="min-w-0 flex-1">
                <span className="rp-row block text-rp-ink">{tTasbih("vibrate")}</span>
                <span className="rp-caption block text-rp-muted">{tTasbih("vibrateHint")}</span>
              </span>
              <Switch checked={vibrate === "1"} onCheckedChange={(on) => setVibrate(on ? "1" : "0")} aria-label={tTasbih("vibrate")} />
            </li>
          ) : null}
        </ul>
      </section>

      <section aria-labelledby="tasbih-today" className="space-y-2">
        <h2 id="tasbih-today" className="rp-caption px-4 text-rp-muted">
          {tTasbih("todayTracking")}
        </h2>
        <dl className="overflow-hidden rounded-rp-md bg-rp-surface">
          <div className={cn(DIVIDER, "flex min-h-[52px] items-center justify-between gap-4 px-4 py-2")}>
            <dt className="rp-row text-rp-ink">{tTasbih("totalIncrements")}</dt>
            <dd className="rp-row tabular-nums text-rp-ink">{num(state.totalIncrements)}</dd>
          </div>
          <div className={cn(DIVIDER, "flex min-h-[52px] items-center justify-between gap-4 px-4 py-2")}>
            <dt className="rp-row text-rp-ink">{tTasbih("cyclesCompleted")}</dt>
            <dd className="rp-row tabular-nums text-rp-ink">{num(state.completedCycles)}</dd>
          </div>
          <div className={cn(DIVIDER, "flex min-h-[52px] items-center justify-between gap-4 px-4 py-2")}>
            <dt className="rp-row text-rp-ink">{tTasbih("lastWeek")}</dt>
            <dd className="rp-row tabular-nums text-rp-ink">{num(weekTotal)}</dd>
          </div>
        </dl>
        <p className="rp-caption px-4 text-rp-muted">{tTasbih("totalNote")}</p>
      </section>
    </div>
  );
}
