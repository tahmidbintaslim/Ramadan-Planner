// Client: record one usage event (src/lib/usage-events.ts). Fire-and-forget, never throws, nothing while the
// visitor asks not to be tracked (Do Not Track or Global Privacy Control).
import { trackingOptedOut } from "@/lib/consent";
import type { UsageEventName } from "@/lib/usage-events";

export function track(name: UsageEventName, path: string = location.pathname): void {
  if (typeof window === "undefined" || trackingOptedOut()) return;
  const locale = document.documentElement.lang.startsWith("en") ? "en" : "bn";
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, path, locale }),
    keepalive: true,
    credentials: "same-origin",
  }).catch(() => {});
}
