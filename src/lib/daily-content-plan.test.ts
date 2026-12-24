import { describe, expect, it } from "vitest";
import plan from "../../content/daily-content.plan.json";
import { DUAS } from "./duas";

// The plan names references only; scripts/seed-daily-content.ts reads the texts from the app's data (#33).
describe("content/daily-content.plan.json", () => {
  it("covers days 1 to 30 once each", () => {
    expect(plan.days.map((d) => d.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it("names a surah:ayah, a known hadith collection and a sourced dua for every day", () => {
    const duaIds = new Set(DUAS.map((d) => d.id));
    const collections = new Set(["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "malik", "nawawi"]);
    for (const d of plan.days) {
      const [surah, ayah] = d.ayah.split(":").map(Number);
      expect(surah, `day ${d.day}`).toBeGreaterThanOrEqual(1);
      expect(surah, `day ${d.day}`).toBeLessThanOrEqual(114);
      expect(ayah, `day ${d.day}`).toBeGreaterThanOrEqual(1);
      expect(collections.has(d.hadith.collection), `day ${d.day}`).toBe(true);
      expect(Number.isInteger(d.hadith.number), `day ${d.day}`).toBe(true);
      expect(duaIds.has(d.dua as never), `day ${d.day}`).toBe(true);
      expect(d.dayTaskBn.trim() && d.dayTaskEn.trim(), `day ${d.day}`).toBeTruthy();
    }
  });

  it("uses 30 different ayahs and stays a draft until a scholar approves it", () => {
    expect(new Set(plan.days.map((d) => d.ayah)).size).toBe(30);
    expect(["draft", "approved"]).toContain(plan.reviewStatus);
    if (plan.reviewStatus === "approved") expect((plan as { reviewedBy?: string }).reviewedBy?.trim()).toBeTruthy();
  });
});
