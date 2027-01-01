"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { fromZonedTime } from "date-fns-tz";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { formatHHMM } from "@/lib/clock-format";
import { useAuth } from "@/components/providers/auth-provider";
import { useGuestReminderRules } from "@/lib/guest-reminders";
import { applyOffset, baseTimeForRule, type RulePrayerTimes } from "@/lib/reminder-time";
import { useCached } from "@/lib/data-cache";
import { shellUrls } from "@/hooks/use-shell-day";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { readStoredLocation, subscribeStoredLocation } from "@/lib/user-location";
import type { ReminderRuleDTO } from "@/actions/planner";
import { PERMISSION_EVENT, hasNativeReminders, nativePermission, requestNativePermission } from "@/lib/native-reminders";

export interface GuestOccurrence {
  rule: ReminderRuleDTO;
  /** The event itself, "HH:mm" at the place. */
  time: string;
  /** When the notification shows (event time + offset). */
  at: Date;
}

/** Today's still-upcoming occurrences of the enabled notification rules, in the place's time zone. */
export function upcomingGuestReminders(
  rules: ReminderRuleDTO[],
  prayerTimes: RulePrayerTimes,
  day: string,
  timeZone: string,
  now: Date,
): GuestOccurrence[] {
  const out: GuestOccurrence[] = [];
  for (const rule of rules) {
    if (!rule.enabled || !rule.channels.includes("push")) continue;
    const base = baseTimeForRule(rule.type, prayerTimes);
    const local = base ? applyOffset(base, rule.offsetMinutes) : null;
    if (!local) continue;
    const at = fromZonedTime(`${day}T${local}:00`, timeZone);
    if (at.getTime() > now.getTime()) out.push({ rule, time: base!, at });
  }
  return out;
}

/** iOS keeps the 64 nearest notifications of an app and drops the rest without a word; stay below it. */
export const NATIVE_LIMIT = 60;

/** The nearest reminders over several days, for a device that shows them itself (use-native-reminders.ts). */
export function upcomingReminderDays(
  rules: ReminderRuleDTO[],
  days: { day: string; prayerTimes: RulePrayerTimes }[],
  timeZone: string,
  now: Date,
): GuestOccurrence[] {
  return days
    .flatMap(({ day, prayerTimes }) => upcomingGuestReminders(rules, prayerTimes, day, timeZone, now))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, NATIVE_LIMIT);
}

/** A reminder's title and text: what happens at which time, true before, at and after it. */
export function useReminderText(): (next: Pick<GuestOccurrence, "rule" | "time">) => { title: string; body: string } {
  const t = useTranslations("reminders");
  const tSalah = useTranslations("salah");
  const locale = useLocale();
  const [clock] = useClockFormat();
  return useCallback(
    ({ rule: { type, label }, time: hhmm }) => {
      const time = formatHHMM(hhmm, locale, clock);
      const name =
        type === "sehri" || type === "iftar" || type === "custom"
          ? t(type)
          : tSalah(type as "fajr" | "dhuhr" | "asr" | "maghrib" | "isha" | "taraweeh" | "tahajjud");
      return { title: label || name, body: type === "sehri" ? t("localSehriBody", { time }) : t("localNotificationBody", { name, time }) };
    },
    [t, tSalah, locale, clock],
  );
}

const SHOWN_PREFIX = "rp_guest_notified_";

function subscribePermission(onChange: () => void): () => void {
  window.addEventListener(PERMISSION_EVENT, onChange);
  return () => window.removeEventListener(PERMISSION_EVENT, onChange);
}
export function readNotificationPermission(): NotificationPermission | "unsupported" {
  if (hasNativeReminders()) return nativePermission();
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

/** This browser's (or the app's) notification permission, live after requestNotificationPermission(). Server: "unsupported". */
export function useNotificationPermission(): NotificationPermission | "unsupported" {
  return useSyncExternalStore(subscribePermission, readNotificationPermission, () => "unsupported");
}

/** Ask once (a user gesture must call this) and tell open screens. */
export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (hasNativeReminders()) return requestNativePermission();
  if (typeof Notification === "undefined") return "unsupported";
  const result = await Notification.requestPermission();
  window.dispatchEvent(new Event(PERMISSION_EVENT));
  return result;
}

async function show(title: string, body: string, tag: string): Promise<void> {
  // One notification per rule and day across tabs and reloads.
  try {
    if (localStorage.getItem(SHOWN_PREFIX + tag)) return;
    localStorage.setItem(SHOWN_PREFIX + tag, "1");
  } catch {
    // Storage off: still show it.
  }
  const options = { body, tag, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png" };
  try {
    const registration = await navigator.serviceWorker?.getRegistration("/");
    if (registration) return await registration.showNotification(title, options);
  } catch {
    // Fall through to the page notification.
  }
  new Notification(title, options);
}

/**
 * Guests (no account, so no server push): while the app is open in this browser and notifications are allowed,
 * today's reminder rules fire as browser notifications. Signed-in users get server push instead (also when the
 * app is closed), which is why the Reminders page asks guests to create an account.
 */
export function useGuestLocalReminders(): void {
  const text = useReminderText();
  const { isGuest, loading } = useAuth();
  const { data: rules } = useGuestReminderRules();
  const today = useLocalTodayISO();
  const permission = useNotificationPermission();
  const active = !loading && isGuest && permission === "granted" && !hasNativeReminders();
  // Nothing until a place is chosen: the server's default city would ring at the wrong hour.
  // Follows the place and the minute corrections: the shell does not render again when Settings changes them.
  const url = useSyncExternalStore(subscribeStoredLocation, () => (active && readStoredLocation() ? shellUrls().today : null), () => null);
  const { data: timings } = useCached<{ prayerTimes?: RulePrayerTimes }>(url);

  useEffect(() => {
    const prayerTimes = timings?.prayerTimes;
    const timeZone = readStoredLocation()?.tz;
    if (!active || !prayerTimes || !timeZone || rules.length === 0) return;
    const timers = upcomingGuestReminders(rules, prayerTimes, today, timeZone, new Date()).map((next) => {
      const { title, body } = text(next);
      return window.setTimeout(() => void show(title, body, `${next.rule.id}_${today}`), next.at.getTime() - Date.now());
    });
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [active, rules, timings, today, text]);
}
