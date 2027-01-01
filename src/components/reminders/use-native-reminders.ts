"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { nextDayISO } from "@/components/today/use-home-timings";
import { listReminderRulesAction, type ReminderRuleDTO } from "@/actions/planner";
import { shellUrls } from "@/hooks/use-shell-day";
import { fetchCached, peekCached } from "@/lib/data-cache";
import { useGuestReminderRules } from "@/lib/guest-reminders";
import { hasNativeReminders, openNativeReminders, refreshNativePermission, replaceNativeReminders } from "@/lib/native-reminders";
import { REMINDERS_CHANGED_EVENT } from "@/lib/pause-reminders";
import { todayISOInZone } from "@/lib/prayer-phase";
import type { RulePrayerTimes } from "@/lib/reminder-time";
import { readStoredLocation, signedInFromCookie, subscribeStoredLocation } from "@/lib/user-location";
import { upcomingReminderDays, useNotificationPermission, useReminderText } from "./use-guest-local-reminders";

/** How far ahead the device's list reaches. The Reminders page says it ("nativeNotifyBody"). */
const DAYS = 7;

/** The coming days' prayer times at the person's place; offline, the days already on the device. */
async function comingDays(timeZone: string): Promise<{ day: string; prayerTimes: RulePrayerTimes }[]> {
  const days = [todayISOInZone(new Date(), timeZone)];
  while (days.length < DAYS) days.push(nextDayISO(days[days.length - 1]));
  const answers = await Promise.all(
    days.map(async (day) => {
      const url = shellUrls(day).today;
      const data = await fetchCached<{ prayerTimes: RulePrayerTimes }>(url).catch(() =>
        peekCached<{ prayerTimes: RulePrayerTimes }>(url),
      );
      return data ? [{ day, prayerTimes: data.prayerTimes }] : [];
    }),
  );
  return answers.flat();
}

/** What the device's list was made from and the last day it covers. Personal: signing out clears it with the list. */
const MADE_KEY = "rp_native_list";
function madeUntil(from: string): string {
  try {
    const made = JSON.parse(localStorage.getItem(MADE_KEY) ?? "null") as { from: string; until: string } | null;
    return made?.from === from ? made.until : "";
  } catch {
    return "";
  }
}
function setMade(from: string, until: string) {
  try {
    localStorage.setItem(MADE_KEY, JSON.stringify({ from, until }));
  } catch {
    // Storage blocked: the next list simply replaces this one.
  }
}

/**
 * In the iPhone and Mac apps: keeps the device's reminder list in step with the person's rules, place and language. It is made
 * again on every opening and every change, for guests and accounts alike (their web view has no web push).
 */
export function useNativeReminders(): void {
  const text = useReminderText();
  const { user, isGuest, loading } = useAuth();
  const { data: guestRules } = useGuestReminderRules();
  const [server, setServer] = useState<{ userId: string; rules: ReminderRuleDTO[] } | null>(null);
  const [opened, setOpened] = useState(0);
  const permission = useNotificationPermission();
  // Nothing until a place is chosen: the default city would ring at the wrong hour. Date, place, calculation and minute corrections in one string.
  const place = useSyncExternalStore(subscribeStoredLocation, () => (hasNativeReminders() && readStoredLocation() ? shellUrls().today : null), () => null);

  useEffect(() => {
    if (!hasNativeReminders()) return;
    const open = () => {
      if (document.visibilityState !== "visible") return;
      setOpened((n) => n + 1);
      void refreshNativePermission().catch(() => {});
    };
    open();
    document.addEventListener("visibilitychange", open);
    return () => document.removeEventListener("visibilitychange", open);
  }, []);

  const userId = user?.id;
  // Another person, or the app opened again after signing out. Before the effects that schedule.
  useEffect(openNativeReminders, [userId, isGuest]);
  useEffect(() => {
    if (!hasNativeReminders() || loading || !userId) return;
    let live = true;
    let latest = 0;
    const read = () => {
      const mine = ++latest;
      void listReminderRulesAction()
        .then((res) => {
          if (live && mine === latest && res.ok) setServer({ userId, rules: res.data });
        })
        .catch(() => {}); // Offline: the device keeps the list it has.
    };
    read();
    window.addEventListener("rp-tracker-updated", read);
    window.addEventListener(REMINDERS_CHANGED_EVENT, read);
    return () => {
      live = false;
      window.removeEventListener("rp-tracker-updated", read);
      window.removeEventListener(REMINDERS_CHANGED_EVENT, read);
    };
  }, [loading, userId, opened]);

  // A saved page opened offline can say "guest" to someone who is signed in: then their rules are unknown, not empty.
  const rules = !isGuest ? (server?.userId === userId ? server?.rules : undefined) : guestRules;
  useEffect(() => {
    if (!hasNativeReminders() || loading || permission !== "granted" || !place || !rules) return;
    if (isGuest && signedInFromCookie(document.cookie)) return;
    const timeZone = readStoredLocation()?.tz;
    if (!timeZone) return;
    let live = true;
    let retry = 0;
    const wanted = rules.some((r) => r.enabled && r.channels.includes("push"));
    // Any one date: the place and its settings without today's.
    const from = JSON.stringify([shellUrls("2000-01-01").today, rules, rules.map((rule) => text({ rule, time: "17:00" }))]);
    void (wanted ? comingDays(timeZone) : Promise.resolve([])).then((days) => {
      // No times at all (offline at a new place): better the old list than none.
      if (!live || (wanted && days.length === 0)) return;
      const until = days.at(-1)?.day ?? "";
      // Offline with fewer days than the list on the device already has: that one stays.
      if (wanted && days.length < DAYS && until < madeUntil(from)) return;
      const make = () => {
        if (!live) return;
        // iOS refuses a time that has just passed, and with it the whole list: one that is due now rings first.
        const now = Date.now();
        const list = upcomingReminderDays(rules, days, timeZone, new Date(now));
        const due = list.filter(({ at }) => at.getTime() <= now + 10_000).at(-1);
        if (due) {
          retry = window.setTimeout(make, due.at.getTime() - now + 1000);
          return;
        }
        void replaceNativeReminders(list.map((next) => ({ ...text(next), at: next.at })))
          .then(() => setMade(from, until))
          .catch(() => {});
      };
      make();
    });
    return () => {
      live = false;
      window.clearTimeout(retry);
    };
  }, [rules, isGuest, loading, permission, place, opened, text]);
}
