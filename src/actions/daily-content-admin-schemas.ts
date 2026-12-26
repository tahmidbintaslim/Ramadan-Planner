// Types and schemas shared by the daily-content admin server functions and the screen (client-safe).
import { z } from "zod";

/** Every editable text of a day, in reading order. */
export const DAILY_TEXT_FIELDS = [
  "ayahAr", "ayahBn", "ayahEn", "ayahRef",
  "hadithAr", "hadithBn", "hadithEn", "hadithRef",
  "duaAr", "duaBn", "duaEn", "duaContext",
  "dayTaskBn", "dayTaskEn", "sourceNote",
] as const;
export type DailyTextField = (typeof DAILY_TEXT_FIELDS)[number];
export type DailyTexts = Record<DailyTextField, string>;

export type ReviewStatus = "pending" | "approved" | "retired";

export interface DailyContentAdminDTO {
  day: number;
  texts: DailyTexts;
  reviewStatus: ReviewStatus;
  /** Who made the last decision: the profile name, or the user id when there is no name. */
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** The version on screen; null when the day has no row yet. Sent back so nobody approves a text they did not see. */
  updatedAt: string | null;
}

export type DailyContentAdminResult<T> = { ok: true; data: T } | { ok: false; error: string };

const day = z.number().int().min(1).max(30);
const text = z.string().trim().max(20_000);

export const saveDailyContentSchema = z.strictObject({
  day,
  updatedAt: z.iso.datetime().nullable(),
  texts: z.strictObject(Object.fromEntries(DAILY_TEXT_FIELDS.map((f) => [f, text])) as Record<DailyTextField, typeof text>),
});
export type SaveDailyContentInput = z.infer<typeof saveDailyContentSchema>;

export const reviewDailyContentSchema = z.strictObject({
  day,
  updatedAt: z.iso.datetime(),
  status: z.enum(["approved", "retired"]),
});
export type ReviewDailyContentInput = z.infer<typeof reviewDailyContentSchema>;
