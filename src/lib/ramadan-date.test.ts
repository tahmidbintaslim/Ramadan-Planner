import { afterEach, describe, expect, it, vi } from "vitest";
import { getRamadanStatus, localRamadanStatus, ramadanStatusFor } from "./ramadan-date";

describe("getRamadanStatus", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts Ramadan on the same day as the timetable for a -1 offset", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-26T06:00:00Z"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/gToH/")) {
          return Response.json({
            code: 200,
            data: { hijri: { day: "14", month: { number: 5, en: "Jumādá al-ūlá" }, year: "1448" } },
          });
        }
        const adj = /\/hToGCalendar\/9\/1448\?.*adjustment=(-?\d+)/.exec(url)?.[1];
        if (adj === undefined) return new Response("", { status: 503 });
        // Live AlAdhan: adjustment=0 starts 1448 on 08-02-2027 and moves the
        // Gregorian dates by the adjustment.
        const start = 8 + Number(adj);
        return Response.json({
          code: 200,
          data: Array.from({ length: 30 }, (_, i) => {
            const d = new Date(Date.UTC(2027, 1, start + i));
            const dd = String(d.getUTCDate()).padStart(2, "0");
            const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
            return { gregorian: { date: `${dd}-${mm}-2027` } };
          }),
        });
      }),
    );

    const status = await getRamadanStatus("Asia/Dhaka", "BD");

    // fetchRamadanTimetable's /calendar call with adjustment=-1 puts day 1 on 09-02-2027.
    expect(status.ramadanStartGregorian).toBe("09-02-2027");
    expect(status.ramadanEndGregorian).toBe("10-03-2027");
    expect(status.daysUntil).toBe(106);
  });

  it("numbers the days in Bangladesh as the Islamic Foundation table does", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-02-09T06:00:00Z"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        // Live answers for this date: ramadan.munafio.com says day 2, AlAdhan with Bangladesh's -1 says day 1.
        if (url.includes("/api/check")) {
          return Response.json({ status: "success", data: { isRamadan: true, hijriDate: { day: { number: 2 }, month: { number: 9, title: "Ramaḍān" }, year: "1448" } } });
        }
        if (url.includes("/gToH/") && url.includes("adjustment=-1")) {
          return Response.json({ code: 200, data: { hijri: { day: "1", month: { number: 9, en: "Ramaḍān" }, year: "1448" } } });
        }
        return new Response("", { status: 503 });
      }),
    );
    expect((await getRamadanStatus("Asia/Dhaka", "BD")).currentDay).toBe(1);
  });
});

describe("the status of a given date", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("answers for the date asked, not the server's clock", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-02-19T17:59:00Z")); // 23:59 in Dhaka, a phone two minutes ahead asks for the 20th
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await getRamadanStatus("Asia/Dhaka", "BD", undefined, 0, "2027-02-20")).currentDay).toBe(12);
    expect((await getRamadanStatus("Asia/Dhaka", "BD")).currentDay).toBe(11);
  });
});

describe("when the source is down", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // 14 Rajab: Bangladesh counted Rajab 1448 from 11 December 2026.
  it("answers without the source (24 Dec 2026, Bangladesh)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-24T16:50:00Z"));
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await getRamadanStatus("Asia/Dhaka", "BD")).toEqual({
      phase: "pre-ramadan",
      currentDay: null,
      daysUntil: 47,
      ramadanStartGregorian: "09-02-2027",
      ramadanEndGregorian: "10-03-2027",
      hijriMonth: 7,
      hijriMonthName: "Rajab",
      hijriDay: "14",
      hijriYear: "1448",
      ramadanTotalDays: 30,
      decisions: [],
    });
  });

  it("knows the first and last day of Ramadan and the days around them", () => {
    const at = (iso: string) => {
      const s = localRamadanStatus(iso, -1, []);
      return [s.phase, s.currentDay, s.daysUntil, s.ramadanStartGregorian];
    };
    expect(at("2027-02-08")).toEqual(["pre-ramadan", null, 1, "09-02-2027"]);
    expect(at("2027-02-09")).toEqual(["ramadan", 1, null, "09-02-2027"]);
    expect(at("2027-03-10")).toEqual(["ramadan", 30, null, "09-02-2027"]);
    expect(at("2027-03-11")).toEqual(["post-ramadan", null, null, null]);
    expect(at("2026-06-20")[0]).toBe("pre-ramadan");
  });
});

describe("abroad, where no sighting is recorded", () => {
  it.each([["SA", 0], ["GB", 0]])("%s follows the Umm al-Qura calendar through Eid and Arafah", (country, offset) => {
    const at = (iso: string) => {
      const s = ramadanStatusFor(country, iso, offset, 0, []);
      return [s.hijriDay, s.hijriMonth];
    };
    expect(at("2027-03-08")).toEqual(["29", 9]);
    expect(at("2027-03-09")).toEqual(["1", 10]);
    expect(at("2027-05-15")).toEqual(["9", 12]);
    expect(ramadanStatusFor(country, "2027-02-10", offset, 0, []).ramadanTotalDays).toBe(29);
  });

  it("Bangladesh keeps its 30th day until the founder confirms the moon", () => {
    expect(ramadanStatusFor("BD", "2027-03-10", -1, 0, [])).toMatchObject({ hijriDay: "30", hijriMonth: 9, ramadanTotalDays: 30 });
  });
});

describe("inRamadanWindow", () => {
  it("is true in Ramadan 1448 (from about 8 Feb 2027) with a day of slack, false in Jumada and Shawwal", async () => {
    const { inRamadanWindow } = await import("./ramadan-date");
    expect(inRamadanWindow("2027-02-20")).toBe(true);
    expect(inRamadanWindow("2026-11-09")).toBe(false);
    expect(inRamadanWindow("2027-04-01")).toBe(false);
    expect(inRamadanWindow("bad")).toBe(false);
  });
});
