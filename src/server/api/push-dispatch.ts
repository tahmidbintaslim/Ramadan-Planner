// Server-only handler for GET/POST /api/push/dispatch, ported from src/app/api/push/dispatch/route.ts.
// Authenticated by a shared secret only (no cookies), so it is exempt from the CSRF check in src/start.ts.
// The secret is never logged or echoed.
import "@tanstack/react-start/server-only";
import * as webpush from "web-push";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fetchPrayerTimes } from "@/lib/prayer-times";
import {
  dueLocalDates,
  dueOccurrenceForRule,
  hasBearerSecret,
  secretMatches,
  toAlAdhanDate,
  type DayPrayerTimes,
} from "@/lib/push-schedule";
import { isAllowedPushEndpoint, validPushKeys } from "@/lib/push-endpoint";
import {
  composeReminderEmail,
  createEmailSender,
  emailIdempotencyKey,
  pushPayload,
  reminderLocale,
} from "@/server/reminder-email";
import { reportCronRun } from "@/server/cron-checkin";
import { guarded, json } from "./http";

const RETRY_MS = 1000;
/** In one run, so a push service that is down cannot use up the run's time. */
const MAX_RETRIES = 5;

function pushStatus(error: unknown): number {
  return typeof error === "object" && error && "statusCode" in error ? Number(error.statusCode) : 0;
}

function isUniqueError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

/** VAPID public key: `VITE_VAPID_PUBLIC_KEY` (the client-side name since the migration), old name as fallback. */
function vapidPublicKey(): string | undefined {
  return (
    process.env.VITE_VAPID_PUBLIC_KEY?.trim() ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ||
    undefined
  );
}

// POST keeps its original contract for manual or external callers:
// PUSH_DISPATCH_SECRET (or CRON_SECRET) as `x-cron-secret` or a Bearer token.
function ensureAuthorized(request: Request): boolean {
  const expected =
    process.env.PUSH_DISPATCH_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim();
  if (!expected) return false;

  if (secretMatches(request.headers.get("x-cron-secret"), expected)) return true;

  return hasBearerSecret(request.headers.get("authorization"), expected);
}

function configureWebPush(): void {
  const publicKey = vapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();

  if (!publicKey || !privateKey || !subject) {
    throw new Error("Missing VAPID configuration");
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
}

const hasChannel = (rule: { channels: unknown }, channel: string) =>
  Array.isArray(rule.channels) && rule.channels.includes(channel);

export async function dispatchDueReminders(now: Date, options: { push?: boolean } = {}) {
  const pushEnabled = options.push ?? true;
  const users = await prisma.userProfile.findMany({
    select: {
      id: true,
      locale: true,
      timezone: true,
      latitude: true,
      longitude: true,
      locationLabel: true,
      reminderRules: {
        where: { enabled: true },
        select: {
          id: true,
          type: true,
          label: true,
          offsetMinutes: true,
          channels: true,
        },
      },
      pushSubscriptions: {
        select: {
          id: true,
          endpoint: true,
          keys: true,
        },
      },
    },
  });

  const emailUsers = new Set(
    users.filter((u) => u.reminderRules.some((rule) => hasChannel(rule, "email"))).map((u) => u.id),
  );
  const email = createEmailSender({ wanted: emailUsers });

  let delivered = 0;
  let retries = 0;
  let emailed = 0;
  let checked = 0;
  let skippedUsers = 0;
  const invalidSubscriptions = new Set<string>();

  for (const user of users) {
    let refused = false;
    // One user's bad data (e.g. an invalid stored time zone) must never abort the run for everyone else.
    try {
      const canPush = pushEnabled && user.pushSubscriptions.length > 0;
      const rules = user.reminderRules.filter(
        (rule) => (canPush && hasChannel(rule, "push")) || (email.enabled && hasChannel(rule, "email")),
      );
      if (rules.length === 0) continue;
      const locale = reminderLocale(user.locale);

      // Usually one local date; two just after local midnight. Each date gets
      // its own prayer times (see dueOccurrenceForRule).
      const days: DayPrayerTimes[] = [];
      for (const day of dueLocalDates(user.timezone, now)) {
        try {
          const timings = await fetchPrayerTimes(
            user.latitude,
            user.longitude,
            toAlAdhanDate(day),
            user.timezone,
            user.locationLabel,
            // Profiles have no country or method column: fetchPrayerTimes derives them from the zone, else coordinates.
          );
          days.push({ day, prayerTimes: timings.prayerTimes });
        } catch {
          // One timing lookup failing must not block everyone else.
        }
      }
      if (days.length === 0) {
        skippedUsers += 1;
        continue;
      }

      for (const rule of rules) {
        const due = dueOccurrenceForRule(rule, days, user.timezone, now);
        if (!due) continue;
        const { scheduledAt } = due;

        checked += 1;
        const copy = {
          type: rule.type,
          label: rule.label,
          offsetMinutes: rule.offsetMinutes,
          scheduledAt,
          timeZone: user.timezone,
          locationLabel: user.locationLabel,
          locale,
        };

        if (email.enabled && hasChannel(rule, "email")) {
          // Its own try/catch: a failed email must not stop this rule's push or the next user.
          try {
            const result = await email.send(user.id, emailIdempotencyKey(rule.id, scheduledAt), () =>
              composeReminderEmail({ ...copy, userId: user.id, ruleId: rule.id }),
            );
            if (result === "sent") emailed += 1;
          } catch (error) {
            console.error("[push/dispatch] email failed", user.id, error instanceof Error ? error.message : "unknown");
          }
        }

        if (!canPush || !hasChannel(rule, "push")) continue;

        for (const subscription of user.pushSubscriptions) {
          // Re-validate before any outbound request: rows stored before the allowlist existed (or written by
          // another path) must not make the server POST to an arbitrary host (SSRF).
          const pushKeys = validPushKeys(subscription.keys);
          if (!isAllowedPushEndpoint(subscription.endpoint) || !pushKeys) {
            invalidSubscriptions.add(subscription.id);
            continue;
          }

          try {
            await prisma.pushDeliveryLog.create({
              data: {
                userId: user.id,
                subscriptionId: subscription.id,
                ruleId: rule.id,
                triggerType: rule.type,
                scheduledFor: scheduledAt,
              },
            });
          } catch (error) {
            if (isUniqueError(error)) {
              // Already sent by an earlier, overlapping run.
              continue;
            }
            // Not recorded, so not sent: a later run could send it twice. The user's other reminders still go out.
            refused = true;
            console.error("[push/dispatch] push not recorded", user.id, error);
            continue;
          }

          const { p256dh, auth } = pushKeys;

          const payload = JSON.stringify(pushPayload(copy));

          try {
            const send = () => webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh, auth } }, payload, { timeout: 5000 });
            await send().catch(async (error) => {
              // The push service is busy (not 500 or 502: it may have sent that one). Tried once more here, because the
              // next run can be too late for this reminder.
              const code = pushStatus(error);
              if ((code !== 429 && code !== 503) || retries++ >= MAX_RETRIES) throw error;
              await new Promise((done) => setTimeout(done, RETRY_MS));
              await send();
            });
            delivered += 1;
          } catch (error) {
            const statusCode = pushStatus(error);

            if (statusCode === 404 || statusCode === 410) {
              await prisma.pushSubscription.delete({ where: { id: subscription.id } });
            } else {
              // E.g. 403: the VAPID keys do not match. Without this line a push nobody got looks like a quiet run.
              console.error("[push/dispatch] push failed", statusCode);
            }
          }
        }
      }
  
      if (refused) skippedUsers += 1;
    } catch (error) {
      skippedUsers += 1;
      console.error("[push/dispatch] user skipped", user.id, error);
    }
  }

  if (invalidSubscriptions.size > 0) {
    // Never sendable (host not allowed, not https, or bad keys): drop them. Endpoints are not logged.
    await prisma.pushSubscription.deleteMany({ where: { id: { in: [...invalidSubscriptions] } } });
    console.warn(`[push/dispatch] removed ${invalidSubscriptions.size} invalid push subscription(s)`);
  }

  return { checked, delivered, emailed, skippedUsers };
}

async function runDispatch(): Promise<Response> {
  const res = await dispatch();
  await reportCronRun(res.ok);
  return res;
}

async function dispatch(): Promise<Response> {
  if (process.env.PUSH_DISPATCH_DEBUG === "1") {
    const hasPublicKey = Boolean(vapidPublicKey());
    const hasPrivateKey = Boolean(process.env.VAPID_PRIVATE_KEY?.trim());
    const hasSubject = Boolean(process.env.VAPID_SUBJECT?.trim());
    console.info(
      `[push/dispatch] VAPID config presence - public: ${hasPublicKey}, private: ${hasPrivateKey}, subject: ${hasSubject}`,
    );
  }

  let push = true;
  try {
    configureWebPush();
  } catch {
    // Without VAPID keys, email reminders still go out when Resend is configured.
    if (!process.env.RESEND_API_KEY?.trim()) {
      return json({ ok: false, error: "Push config missing" }, { status: 500 });
    }
    push = false;
  }

  try {
    const result = await dispatchDueReminders(new Date(), { push });
    // A skipped user got no reminder: say so, or the scheduler and Sentry's monitor see a healthy run.
    const ok = result.skippedUsers === 0;
    return json({ ok, ...result }, { status: ok ? 200 : 500 });
  } catch (error) {
    console.error("[push/dispatch] dispatch failed", error);
    return json(
      { ok: false, error: "Dispatch temporarily unavailable" },
      { status: 503 },
    );
  }
}

const unauthorized = () => json({ ok: false, error: "Unauthorized" }, { status: 401 });

// Scheduler entry point (GitHub Actions cron, Vercel Cron). Both send
// `Authorization: Bearer <CRON_SECRET>`; nothing else is accepted on GET.
export function handlePushDispatchGet(request: Request): Promise<Response> {
  return guarded("api/push/dispatch", async () => {
    if (!hasBearerSecret(request.headers.get("authorization"), process.env.CRON_SECRET)) {
      return unauthorized();
    }
    return runDispatch();
  });
}

export function handlePushDispatchPost(request: Request): Promise<Response> {
  return guarded("api/push/dispatch", async () => {
    if (!ensureAuthorized(request)) {
      return unauthorized();
    }
    return runDispatch();
  });
}
