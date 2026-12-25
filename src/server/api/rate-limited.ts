// Server-only: the route handlers that sit behind the best-effort per-IP limiter (src/server/rate-limit.ts).
// One bucket set per route, 60 requests/minute/IP each. The public proxies call upstream APIs (AlAdhan,
// IslamicAPI, ...) on a cache miss, and push subscribe writes to the database, so these are the routes a
// single client could most cheaply abuse. Vercel Firewall rules are the real layer (docs/security.md).
import "@tanstack/react-start/server-only";
import { createRateLimiter, DEFAULT_LIMIT, withRateLimit } from "@/server/rate-limit";
import { handleMcp } from "@/server/mcp";
import { handlePushSubscribe } from "./push-subscribe";
import { handleQuran } from "./quran";
import { handleRamadan } from "./ramadan";
import { handleRamadanTimetable } from "./ramadan-timetable";
import { handleTimings } from "./timings";
import { handleUsageEvent } from "./usage-events";

const limiters = {
  quranSearch: createRateLimiter(DEFAULT_LIMIT),
  timings: createRateLimiter(DEFAULT_LIMIT),
  ramadan: createRateLimiter(DEFAULT_LIMIT),
  ramadanTimetable: createRateLimiter(DEFAULT_LIMIT),
  pushSubscribe: createRateLimiter(DEFAULT_LIMIT),
  usageEvents: createRateLimiter(DEFAULT_LIMIT),
  // Higher: hosted assistants send many people's calls from a few shared addresses.
  mcp: createRateLimiter({ limit: 600, windowMs: 60_000 }),
};

/** Only the search (?q=) is limited: it does work per request, while a whole-Quran download is 114 cached reads. */
export const rateLimitedQuran = (request: Request) =>
  new URL(request.url).searchParams.has("q")
    ? withRateLimit(limiters.quranSearch, request, () => handleQuran(request))
    : handleQuran(request);

export const rateLimitedTimings = (request: Request) =>
  withRateLimit(limiters.timings, request, () => handleTimings(request));

export const rateLimitedRamadan = (request: Request) =>
  withRateLimit(limiters.ramadan, request, () => handleRamadan(request));

export const rateLimitedRamadanTimetable = (request: Request) =>
  withRateLimit(limiters.ramadanTimetable, request, () => handleRamadanTimetable(request));

export const rateLimitedPushSubscribe = (request: Request) =>
  withRateLimit(limiters.pushSubscribe, request, () => handlePushSubscribe(request));

export const rateLimitedUsageEvent = (request: Request) =>
  withRateLimit(limiters.usageEvents, request, () => handleUsageEvent(request));

export const rateLimitedMcp = (request: Request) => withRateLimit(limiters.mcp, request, () => handleMcp(request));
