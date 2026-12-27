// Reminders the iPhone app schedules on the phone itself (@capacitor/local-notifications): its web view has no web push.
// Loaded only there, by native-reminders-loader.tsx.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Bell, BellOff } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";
import { listReminderRulesAction, type ReminderRuleDTO } from "@/actions/planner";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { useAuth } from "@/components/providers/auth-provider";
import { LocationSheet } from "@/components/onboarding/location-sheet";
import { Button } from "@/components/ui/button";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { shellUrls } from "@/hooks/use-shell-day";
import { fetchCached, peekCached, setCached } from "@/lib/data-cache";
import { useGuestReminderRules } from "@/lib/guest-reminders";
import { shiftISO } from "@/lib/local-day";
import { nativeNotifications } from "@/lib/native-notifications";
import { todayISOInZone } from "@/lib/prayer-phase";
import type { RulePrayerTimes } from "@/lib/reminder-time";
import { readStoredLocation, subscribeStoredLocation } from "@/lib/user-location";
import {
  REMINDER_RULES_EVENT,
  reminderName,
  requestNotificationPermission,
  setNativePermission,
  upcomingGuestReminders,
  useNotificationPermission,
  type GuestOccurrence,
} from "./use-guest-local-reminders";

/** iOS keeps the 64 soonest pending notifications of an app and drops the rest. */
const IOS_LIMIT = 64;
// shortcut: with one or two reminders iOS could hold more days, raise it if people leave the app closed for weeks.
const DAYS_AHEAD = 14;
/** How long a later day's times are used before they are asked for again. */
const LATER_FRESH_MS = 6 * 3_600_000;

/** The nearest reminders over several days, soonest first, as many as iOS keeps. */
export function planReminders(
  rules: ReminderRuleDTO[],
  days: { day: string; prayerTimes: RulePrayerTimes }[],
  timeZone: string,
  now: Date,
): GuestOccurrence[] {
  return days
    .flatMap(({ day, prayerTimes }) => upcomingGuestReminders(rules, prayerTimes, day, timeZone, now))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, IOS_LIMIT);
}

type Timings = { prayerTimes: RulePrayerTimes; loadedAt?: number };

/**
 * A later day's times are kept under a key of their own: under the screens' key, a time corrected on the server would
 * not reach the Today screen of that day.
 */
const laterKey = (url: string) => url.replace(/#|$/, (end) => `&ahead=1${end}`);

async function loadLaterDay(url: string): Promise<void> {
  const [path] = url.split("#");
  const loadedAt = peekCached<Timings>(laterKey(path))?.loadedAt ?? 0;
  if (Date.now() - loadedAt < LATER_FRESH_MS) return;
  const res = await fetch(path);
  const data = (await res.json()) as Timings;
  if (res.ok && data.prayerTimes) setCached(laterKey(path), { ...data, loadedAt: Date.now() });
}

/** The next days at the stored place, with the URL and the cache key of each one's times. */
function daysAhead(timeZone: string) {
  const today = todayISOInZone(new Date(), timeZone);
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const day = shiftISO(today, i);
    const url = shellUrls(day).today;
    return { day, url, later: i > 1, key: i > 1 ? laterKey(url) : url };
  });
}

/** The times every screen shows, as far as this device knows them. */
const knownDays = (days: ReturnType<typeof daysAhead>) =>
  days.flatMap(({ day, key }) => {
    const data = peekCached<Timings>(key);
    return data ? [{ day, prayerTimes: data.prayerTimes }] : [];
  });

/** Makes `items` the phone's only pending reminders: ids 1..n replace the earlier ones, the rest are cancelled. */
async function replacePending(items: { title: string; body: string; at: Date }[]) {
  const plugin = nativeNotifications()!;
  const { notifications } = await plugin.getPending();
  const stale = notifications.filter(({ id }) => id > items.length).map(({ id }) => ({ id }));
  if (stale.length) await plugin.cancel({ notifications: stale });
  if (!items.length) return;
  await plugin.schedule({
    // A name iOS does not find plays its default sound; without one the notification is silent.
    notifications: items.map(({ title, body, at }, i) => ({ id: i + 1, title, body, sound: "default", schedule: { at } })),
  });
}

/** One change at a time, so an earlier one cannot overwrite a later one. */
let queue: Promise<unknown> = Promise.resolve();

/** Renders nothing: reschedules on open, on return, at midnight and when rules, place, times or language change. */
export function NativeReminderSync() {
  const t = useTranslations("reminders");
  const tSalah = useTranslations("salah");
  const { isGuest, loading } = useAuth();
  const { data: guestRules } = useGuestReminderRules();
  const permission = useNotificationPermission();
  useLocalTodayISO();
  // Changes with the day, the place, its calculation and the minute corrections.
  const url = useSyncExternalStore(subscribeStoredLocation, () => shellUrls().today, () => null);
  const [wakes, setWakes] = useState(0);

  useEffect(() => {
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      setWakes((n) => n + 1);
      // The person may have changed it in the Settings app.
      nativeNotifications()!.checkPermissions().then((p) => setNativePermission(p.display)).catch(() => {});
    };
    wake();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener(REMINDER_RULES_EVENT, wake);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener(REMINDER_RULES_EVENT, wake);
    };
  }, []);

  useEffect(() => {
    // Not asked yet: scheduling would make iOS ask, and that waits for a tap.
    if (loading || !url || (permission !== "granted" && permission !== "denied")) return;
    let live = true;
    // Refused by iOS: what is already scheduled stays, and the next return tries again.
    const set = (items: Parameters<typeof replacePending>[0]) => {
      queue = queue.then(() => (live ? replacePending(items) : undefined)).catch(() => {});
    };
    const run = async () => {
      let rules: ReminderRuleDTO[] = [];
      const loc = readStoredLocation();
      // Without a chosen place the times would be a default city's: no reminders, and the card asks for the place.
      if (permission === "granted" && loc) {
        if (isGuest) rules = guestRules;
        else {
          const res = await listReminderRulesAction();
          if (!res.ok) return;
          rules = res.data;
        }
      }
      rules = rules.filter((r) => r.enabled && r.channels.includes("push"));
      if (!loc || !rules.length) return set([]);
      const days = daysAhead(loc.tz);
      let planned = "";
      const plan = () => {
        const known = knownDays(days);
        const same = planned === (planned = JSON.stringify(known));
        // No times at all (offline on a new place): keep what is set.
        if (!known.length || same) return;
        set(
          planReminders(rules, known, loc.tz, new Date()).map(({ rule, at }) => {
            const name = reminderName(rule.type, t, tSalah);
            return { title: rule.label || name, body: t("localNotificationBody", { name }), at };
          }),
        );
      };
      // At once with the known times: iOS stops the page soon after the app is closed.
      plan();
      await Promise.allSettled(days.map(({ url, later }) => (later ? loadLaterDay(url) : fetchCached(url))));
      plan();
    };
    void run().catch(() => {});
    return () => {
      live = false;
    };
  }, [loading, isGuest, guestRules, permission, url, wakes, t, tSalah]);

  return null;
}

/** The Reminders screen's note in the iPhone app: not asked yet, on, or blocked with the way to allow it. */
export function NativeReminderCard() {
  const t = useTranslations("reminders");
  const permission = useNotificationPermission();
  const noPlace = useSyncExternalStore(subscribeStoredLocation, () => readStoredLocation() === null, () => false);
  const [placeOpen, setPlaceOpen] = useState(false);
  if (permission === "unsupported") return null;
  if (noPlace) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-rp-md bg-rp-surface px-4 py-3" data-testid="reminder-native-note">
        <p className="rp-row min-w-0 flex-[1_1_9rem] text-rp-ink">{t("nativeNoPlace")}</p>
        <Button variant="soft" size="sm" onClick={() => setPlaceOpen(true)}>
          {t("nativeChoosePlace")}
        </Button>
        <LocationSheet open={placeOpen} onOpenChange={setPlaceOpen} />
      </div>
    );
  }
  const on = permission === "granted";
  const Icon = on ? Bell : BellOff;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-rp-md bg-rp-surface px-4 py-3" data-testid="reminder-native-note">
      <Icon size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className={on ? "shrink-0 text-rp-accent" : "shrink-0 text-destructive"} />
      <div className="min-w-0 flex-[1_1_9rem]" role="status">
        <p className="rp-row text-rp-ink">{t(on ? "nativeOn" : "pushOffTitle")}</p>
        <p className="rp-small text-rp-muted">{t(on ? "nativeOnBody" : permission === "denied" ? "nativeDenied" : "nativeAsk")}</p>
      </div>
      {permission === "default" ? (
        <Button variant="soft" size="sm" onClick={() => void requestNotificationPermission().catch(() => {})}>
          {t("pushTurnOn")}
        </Button>
      ) : null}
    </div>
  );
}
