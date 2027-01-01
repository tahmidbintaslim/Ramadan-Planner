// The public MCP server (POST /mcp): lets AI assistants (Claude, ChatGPT and other MCP clients) read prayer times,
// the Ramadan timetable and the Quran from the same services the app uses. Read-only and signed-out: it never sees
// a user's data. Stateless: every request gets its own server, so any Vercel instance can answer.
// Setup and the store submission steps: docs/ai.md.
import "@tanstack/react-start/server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { DISTRICTS, normalizeDistrictQuery } from "@/lib/districts";
import { nameLanguage, searchCities } from "@/lib/geocoding";
import { moonToday } from "@/lib/moon";
import { fetchPrayerTimes, todayDateString } from "@/lib/prayer-times";
import { fetchRamadanTimetable } from "@/lib/ramadan-timetable";
import { CANONICAL_APP_URL, isValidDateParam } from "./api/http";

/** Ayahs returned by one get_quran_verses call, so a long surah does not flood the conversation. */
const MAX_AYAHS = 50;
const DAY_MS = 86_400_000;

/** A problem the assistant can fix by calling again with other input. Its message is shown; other errors are not. */
class InputError extends Error {}

interface Place {
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
  country?: string;
}

/** "Sylhet", "সিলেট", "London" or "Paris, France" to coordinates: Bangladesh districts first, then world cities. */
export async function resolvePlace(input: string): Promise<Place> {
  const [name, ...rest] = input.split(",").map((s) => s.trim());
  const hint = rest.join(" ").toLowerCase();
  if (!hint || /^(bangladesh|bd|বাংলাদেশ)$/.test(hint)) {
    const q = normalizeDistrictQuery(name);
    const d = DISTRICTS.find((x) => [x.en, x.bn, ...(x.aliases ?? [])].some((n) => normalizeDistrictQuery(n) === q));
    if (d) return { name: `${d.en}, Bangladesh`, latitude: d.lat, longitude: d.lng, timezone: "Asia/Dhaka", country: "BD" };
  }
  const lang = nameLanguage(name);
  // Two short tries: a lookup normally takes well under a second, and a stalled connection is worth replacing.
  const search = () => searchCities(name, lang, AbortSignal.timeout(4000));
  const cities = await search().catch(search).catch((error) => {
    console.error("[mcp] city search failed", error);
    throw new InputError("City search is not answering right now. Try again shortly, or use a Bangladesh district.");
  });
  const city = cities.find((c) => !hint || c.detail.toLowerCase().includes(hint) || c.country_code?.toLowerCase() === hint);
  if (!city) {
    const found = cities.map((c) => `${c.name}, ${c.detail}`).join("; ");
    throw new InputError(found ? `No match for "${input}". Did you mean: ${found}?` : `No place called "${input}" was found.`);
  }
  const { latitude, longitude, timezone } = city;
  return { name: [city.name, city.detail].filter(Boolean).join(", "), latitude, longitude, timezone, country: city.country_code };
}

/** DD-MM-YYYY (the services' form) to YYYY-MM-DD and back: the parts are simply reversed. */
const flipDate = (date: string) => date.split("-").reverse().join("-");
/** About 1 km, as /api/timings does, so nearby callers share one upstream request. */
const round = (n: number) => Math.round(n * 100) / 100;

const OFFICIAL = "Islamic Foundation Bangladesh, official Ramadan 1448 table";
const sourceName = (source?: string) =>
  source === "ifb" ? OFFICIAL : source === "local" ? "Ramadan Planner's own calculation (AlAdhan was unreachable)" : "AlAdhan";

async function prayerTimes(input: { place: string; date?: string }) {
  if (input.date && (!isValidDateParam(input.date) || Math.abs(Date.parse(input.date) - Date.now()) > 400 * DAY_MS)) {
    throw new InputError("date must be a real date written YYYY-MM-DD, within about a year of today.");
  }
  const place = await resolvePlace(input.place);
  const date = input.date ? flipDate(input.date) : todayDateString(place.timezone);
  const { country } = place;
  const data = await fetchPrayerTimes(round(place.latitude), round(place.longitude), date, place.timezone, place.name, { country });
  const { sehri, iftar, ...prayers } = data.prayerTimes;
  const { day, month, year } = data.hijriDate;
  return {
    place: place.name,
    timezone: place.timezone,
    date: flipDate(date),
    hijriDate: `${day} ${month} ${year}${data.moon && moonToday(data.moon, flipDate(date)).expected ? " (expected, waiting for the moon sighting)" : ""}`,
    sehriEnds: sehri,
    iftar,
    prayers,
    source: data.official ? `Sehri, Fajr and iftar: ${OFFICIAL}. Other prayers: ${sourceName(data.source)}` : sourceName(data.source),
    url: `${CANONICAL_APP_URL}/timetable?lang=en`,
  };
}

async function ramadanTimetable(input: { place: string }) {
  const place = await resolvePlace(input.place);
  const { country } = place;
  const t = await fetchRamadanTimetable(round(place.latitude), round(place.longitude), place.timezone, place.name, { country });
  return {
    place: place.name,
    timezone: place.timezone,
    hijriYear: t.hijriYear,
    note:
      t.moon?.startConfirmed && t.moon.endConfirmed
        ? "The start and the end are confirmed."
        : t.moon?.startConfirmed
          ? "The start is confirmed. Ramadan has 29 or 30 days: the last day depends on the moon sighting."
          : "Dates are expected; Ramadan starts when the moon is sighted, which can move them by a day.",
    days: t.days.map((d) => ({ day: d.day, date: flipDate(d.gregorianDate), sehriEnds: d.sehri, fajr: d.fajr, iftar: d.iftar })),
    source: sourceName(t.source),
    url: `${CANONICAL_APP_URL}/timetable?lang=en`,
  };
}

async function quranVerses(input: { surah: number; from: number; to?: number }) {
  // Lazy, as in /api/quran: a broken database config must not take the other tools down.
  const { fetchSurah } = await import("@/lib/quran");
  const surah = await fetchSurah(input.surah);
  if (!surah) throw new InputError("The Quran text is temporarily unavailable. Try again shortly.");
  const to = Math.min(input.to ?? surah.totalAyah, surah.totalAyah, input.from + MAX_AYAHS - 1);
  if (input.from > to) {
    throw new InputError(`Surah ${input.surah} has ${surah.totalAyah} ayahs; "from" must not be after "to" or the last ayah.`);
  }
  return {
    surah: surah.surahNo,
    name: surah.nameEnglish,
    nameArabic: surah.nameArabic,
    meaning: surah.nameTranslation,
    totalAyahs: surah.totalAyah,
    from: input.from,
    to,
    ayahs: surah.ayahs
      .filter((a) => a.ayahNo >= input.from && a.ayahNo <= to)
      .map((a) => ({ ayah: a.ayahNo, arabic: a.textArabic, english: a.textEnglish, bengali: a.textBengali })),
    source: "Translations: Saheeh International (English) and Muhiuddin Khan (Bengali), from Tanzil.",
    url: `${CANONICAL_APP_URL}/quran/${surah.surahNo}?lang=en`,
  };
}

/** Runs a tool: its result as text and structured content, or an error the assistant can act on. */
async function answer(run: () => Promise<Record<string, unknown>>) {
  try {
    const result = await run();
    return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
  } catch (error) {
    if (!(error instanceof InputError)) console.error("[mcp] tool failed", error);
    const text = error instanceof InputError ? error.message : "This is temporarily unavailable. Try again shortly.";
    return { isError: true, content: [{ type: "text" as const, text }] };
  }
}

// openWorld: false because the tools only look up fixed reference data.
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const time = z.string().describe("Local time, 24-hour HH:MM");
const place = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .describe('A Bangladesh district or any city, in English or Bengali. Add the country if the name is common: "Paris, France".');

function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "ramadan-planner",
    title: "Ramadan Planner",
    version: "1.0.0",
    websiteUrl: CANONICAL_APP_URL,
    icons: [{ src: `${CANONICAL_APP_URL}/icons/icon-512.png`, mimeType: "image/png", sizes: ["512x512"] }],
  });

  server.registerTool(
    "get_prayer_times",
    {
      title: "Get prayer times",
      description: "Returns the five prayer times, sunrise, end of sehri, iftar and the Hijri date for one place on one day.",
      inputSchema: { place, date: z.string().optional().describe("YYYY-MM-DD. Default: today at that place.") },
      outputSchema: {
        place: z.string(),
        timezone: z.string(),
        date: z.string(),
        hijriDate: z.string(),
        sehriEnds: time,
        iftar: time,
        prayers: z.object({ fajr: time, sunrise: time, dhuhr: time, asr: time, maghrib: time, isha: time }),
        source: z.string(),
        url: z.string(),
      },
      annotations: READ_ONLY,
    },
    (input) => answer(() => prayerTimes(input)),
  );

  server.registerTool(
    "get_ramadan_timetable",
    {
      title: "Get Ramadan timetable",
      description: "Returns the end of sehri, Fajr and iftar for every day of the current or next Ramadan at one place.",
      inputSchema: { place },
      outputSchema: {
        place: z.string(),
        timezone: z.string(),
        hijriYear: z.string(),
        note: z.string(),
        days: z.array(z.object({ day: z.number(), date: z.string(), sehriEnds: time, fajr: time, iftar: time })),
        source: z.string(),
        url: z.string(),
      },
      annotations: READ_ONLY,
    },
    (input) => answer(() => ramadanTimetable(input)),
  );

  server.registerTool(
    "get_quran_verses",
    {
      title: "Get Quran verses",
      description: `Returns ayahs of one surah in Arabic with published English and Bengali translations, up to ${MAX_AYAHS} per call.`,
      inputSchema: {
        surah: z.number().int().min(1).max(114).describe("Surah number"),
        from: z.number().int().min(1).default(1).describe("First ayah"),
        to: z.number().int().min(1).optional().describe("Last ayah. Default: the end of the surah."),
      },
      outputSchema: {
        surah: z.number(),
        name: z.string(),
        nameArabic: z.string(),
        meaning: z.string(),
        totalAyahs: z.number(),
        from: z.number(),
        to: z.number(),
        ayahs: z.array(z.object({ ayah: z.number(), arabic: z.string(), english: z.string(), bengali: z.string() })),
        source: z.string(),
        url: z.string(),
      },
      annotations: READ_ONLY,
    },
    (input) => answer(() => quranVerses(input)),
  );

  return server;
}

const rpcError = (status: number, code: number, message: string) =>
  Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers: { "Cache-Control": "no-store" } });

export async function handleMcp(request: Request): Promise<Response> {
  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return rpcError(400, -32700, "Parse error");
  }
  // One call per request: a batch would get many upstream lookups past the per-IP limit.
  if (Array.isArray(parsedBody)) return rpcError(400, -32600, "Batch requests are not supported");
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await createMcpServer().connect(transport);
  return transport.handleRequest(request, { parsedBody });
}

/** No server-to-client stream and no sessions to delete: clients fall back to POST. */
export const mcpMethodNotAllowed = () => {
  const response = rpcError(405, -32000, "Method not allowed. This MCP server answers POST only.");
  response.headers.set("Allow", "POST");
  return response;
};
