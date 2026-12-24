// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { needsCsrfCheck } from "@/start";

const lib = vi.hoisted(() => ({ prayer: vi.fn(), timetable: vi.fn(), surah: vi.fn(), cities: vi.fn() }));
vi.mock("@clerk/tanstack-react-start/server", () => ({ clerkMiddleware: () => ({}) }));
vi.mock("@/lib/prayer-times", async (original) => ({ ...(await original<object>()), fetchPrayerTimes: lib.prayer }));
vi.mock("@/lib/ramadan-timetable", () => ({ fetchRamadanTimetable: lib.timetable }));
vi.mock("@/lib/quran", () => ({ fetchSurah: lib.surah }));
vi.mock("@/lib/geocoding", () => ({ searchCities: lib.cities }));

import { handleMcp, mcpMethodNotAllowed } from "./mcp";

const URL_ = "https://app.example/mcp";
const PARIS = { id: 1, name: "Paris", detail: "Île-de-France, France", country_code: "FR", latitude: 48.853, longitude: 2.349, timezone: "Europe/Paris" };
const PARIS_US = { ...PARIS, id: 2, detail: "Texas, United States", country_code: "US", timezone: "America/Chicago" };

/** A real MCP client talking to the handler. */
async function connect() {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(URL_), {
      fetch: async (url, init) => {
        const request = new Request(url, init);
        return request.method === "POST" ? handleMcp(request) : mcpMethodNotAllowed();
      },
    }),
  );
  return client;
}
const call = async (name: string, args: Record<string, unknown>) => {
  const r = await (await connect()).callTool({ name, arguments: args });
  return { error: r.isError, text: (r.content as { text: string }[])[0].text, data: r.structuredContent as Record<string, never> };
};

beforeEach(() => {
  lib.cities.mockResolvedValue([PARIS, PARIS_US]);
  lib.prayer.mockResolvedValue({
    prayerTimes: { fajr: "05:17", sunrise: "06:37", dhuhr: "11:58", asr: "15:40", maghrib: "17:20", isha: "18:40", sehri: "05:14", iftar: "17:20" },
    hijriDate: { day: "13", month: "Rajab", year: "1448" },
    source: "aladhan",
  });
  lib.timetable.mockResolvedValue({
    hijriYear: "1448",
    days: [{ day: 1, gregorianDate: "09-02-2027", weekday: "Tue", sehri: "05:14", fajr: "05:17", iftar: "17:52", maghrib: "17:52" }],
  });
  lib.surah.mockResolvedValue({
    surahNo: 2, nameEnglish: "Al-Baqara", nameArabic: "ar", nameTranslation: "The Cow", totalAyah: 286,
    ayahs: Array.from({ length: 286 }, (_, i) => ({ ayahNo: i + 1, textArabic: "a", textEnglish: "e", textBengali: "b" })),
  });
});
afterEach(() => vi.clearAllMocks());

describe("MCP server", () => {
  it("lists only read-only tools, each with a title", async () => {
    const { tools } = await (await connect()).listTools();
    expect(tools.map((t) => t.name)).toEqual(["get_prayer_times", "get_ramadan_timetable", "get_quran_verses"]);
    for (const t of tools) {
      expect(t.title).toBeTruthy();
      expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    }
  });

  it("answers for a Bangladesh district in Bengali with the Bangladesh calculation, without a city search", async () => {
    const { data } = await call("get_prayer_times", { place: "সিলেট", date: "2027-02-09" });
    expect(lib.cities).not.toHaveBeenCalled();
    expect(lib.prayer).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), "09-02-2027", "Asia/Dhaka", "Sylhet, Bangladesh", { country: "BD" });
    expect(data).toMatchObject({ date: "2027-02-09", sehriEnds: "05:14", iftar: "17:20", hijriDate: "13 Rajab 1448", source: "AlAdhan" });
  });

  it("uses the country to pick between cities of the same name", async () => {
    expect((await call("get_prayer_times", { place: "Paris, United States" })).data).toMatchObject({ timezone: "America/Chicago" });
    const miss = await call("get_prayer_times", { place: "Paris, Japan" });
    expect(miss.error).toBe(true);
    expect(miss.text).toContain("Did you mean: Paris, Île-de-France, France");
  });

  it("does not take a district for a city that only starts like one", async () => {
    lib.cities.mockResolvedValue([{ ...PARIS, name: "Nara", detail: "Japan", country_code: "JP", timezone: "Asia/Tokyo" }]);
    expect((await call("get_prayer_times", { place: "Nara" })).data).toMatchObject({ place: "Nara, Japan" });
  });

  it("tries the city search again once, then says so", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    lib.cities.mockRejectedValueOnce(new Error("timeout"));
    expect((await call("get_prayer_times", { place: "Paris" })).data).toMatchObject({ timezone: "Europe/Paris" });
    lib.cities.mockRejectedValue(new Error("timeout"));
    expect((await call("get_prayer_times", { place: "Paris" })).text).toContain("City search is not answering");
  });

  it("returns the timetable with ISO dates and the moon-sighting note", async () => {
    const { data } = await call("get_ramadan_timetable", { place: "Dhaka" });
    expect(data).toMatchObject({ hijriYear: "1448", days: [{ day: 1, date: "2027-02-09", sehriEnds: "05:14", iftar: "17:52" }] });
    expect(data.note).toContain("moon");
  });

  it("caps a long surah and credits the translations", async () => {
    const { data } = await call("get_quran_verses", { surah: 2, from: 255 });
    expect(data).toMatchObject({ from: 255, to: 286 });
    expect((await call("get_quran_verses", { surah: 2 })).data).toMatchObject({ from: 1, to: 50 });
    expect(data.source).toContain("Saheeh International");
  });

  it("explains bad input and hides internal errors", async () => {
    expect((await call("get_prayer_times", { place: "Dhaka", date: "2027-02-31" })).text).toContain("YYYY-MM-DD");
    expect((await call("get_quran_verses", { surah: 2, from: 300 })).text).toContain("286 ayahs");
    expect((await call("get_quran_verses", { surah: 115 })).error).toBe(true);
    vi.spyOn(console, "error").mockImplementation(() => {});
    lib.prayer.mockRejectedValue(new Error("postgres://secret"));
    const failed = await call("get_prayer_times", { place: "Dhaka" });
    expect(failed.error).toBe(true);
    expect(failed.text).not.toContain("secret");
  });

  it("refuses batches, bad JSON and GET", async () => {
    const post = (body: string) => handleMcp(new Request(URL_, { method: "POST", body }));
    expect((await post("[]")).status).toBe(400);
    expect((await post("{")).status).toBe(400);
    expect(mcpMethodNotAllowed().status).toBe(405);
  });

  it("is reachable cross-site, and only at its exact path", () => {
    const check = (path: string) => needsCsrfCheck({ request: new Request(`https://app.example${path}`, { method: "POST" }), handlerType: "router" });
    expect(check("/mcp")).toBe(false);
    expect(check("/MCP")).toBe(true);
    expect(check("/mcp/x")).toBe(true);
  });
});
