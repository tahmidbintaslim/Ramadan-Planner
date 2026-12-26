// Tells Sentry's cron monitor "reminders" how each run of the reminder job went. The job needs the scheduler, the site
// and the database, so three missed or failed runs in a row (15 minutes) mean one of them is down, and Sentry emails.
// The first check-in creates the monitor. Production only.
import "@tanstack/react-start/server-only";

const MONITOR = {
  schedule: { type: "crontab", value: "*/5 * * * *" },
  checkin_margin: 5,
  timezone: "UTC",
  failure_issue_threshold: 3,
  recovery_threshold: 1,
};

export async function reportCronRun(ok: boolean): Promise<void> {
  const dsn = process.env.SENTRY_DSN || process.env.VITE_SENTRY_DSN;
  if (!dsn || process.env.VERCEL_ENV !== "production") return;
  try {
    const { origin, pathname, username } = new URL(dsn);
    await fetch(`${origin}/api${pathname}/cron/reminders/${username}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: ok ? "ok" : "error", monitor_config: MONITOR }),
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // Sentry unreachable: it reports the missed check-in itself.
  }
}
