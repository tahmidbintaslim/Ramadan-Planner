// Server-only: the daily texts' review screen (/admin/daily-content, #33). Admin rights are checked here on every
// call. Only an approved row is ever served to visitors (src/server/api/daily-content.ts).
import "@tanstack/react-start/server-only";
import type { DailyContent } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { dailyContentIssues } from "@/lib/daily-content-validate";
import { requireAdmin } from "@/server/admin-users-impl";
import {
  DAILY_TEXT_FIELDS,
  reviewDailyContentSchema,
  saveDailyContentSchema,
  type DailyContentAdminDTO,
  type DailyContentAdminResult,
  type DailyTexts,
  type ReviewStatus,
} from "@/actions/daily-content-admin-schemas";

const textsOf = (row: DailyContent | undefined) =>
  Object.fromEntries(DAILY_TEXT_FIELDS.map((f) => [f, row?.[f] ?? ""])) as DailyTexts;

async function toDTOs(rows: DailyContent[]): Promise<DailyContentAdminDTO[]> {
  const ids = [...new Set(rows.flatMap((r) => (r.reviewedBy ? [r.reviewedBy] : [])))];
  const profiles = ids.length
    ? await prisma.userProfile.findMany({ where: { id: { in: ids } }, select: { id: true, displayName: true } })
    : [];
  const names = new Map(profiles.map((p) => [p.id, p.displayName.trim()]));
  return rows.map((r) => ({
    day: r.day,
    texts: textsOf(r),
    reviewStatus: r.reviewStatus as ReviewStatus,
    reviewedBy: r.reviewedBy ? names.get(r.reviewedBy) || r.reviewedBy : null,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

/** The row only while it is the version the admin saw. Postgres keeps microseconds, the browser milliseconds. */
function sameVersion(day: number, updatedAt: string) {
  const from = new Date(updatedAt);
  return { day, updatedAt: { gte: from, lt: new Date(from.getTime() + 1) } };
}

/** Always 30 days; a day without a row comes back empty and pending. */
export async function listDailyContentImpl(userId: string): Promise<DailyContentAdminResult<DailyContentAdminDTO[]>> {
  const admin = await requireAdmin(userId);
  if (!admin.ok) return admin;

  const byDay = new Map((await toDTOs(await prisma.dailyContent.findMany())).map((r) => [r.day, r]));
  return {
    ok: true,
    data: Array.from(
      { length: 30 },
      (_, i): DailyContentAdminDTO =>
        byDay.get(i + 1) ?? {
          day: i + 1,
          texts: textsOf(undefined),
          reviewStatus: "pending",
          reviewedBy: null,
          reviewedAt: null,
          updatedAt: null,
        },
    ),
  };
}

/** Saves a day's texts. Any edit makes the day pending again: a review covers only the text that was reviewed. */
export async function saveDailyContentImpl(
  userId: string,
  input: unknown,
): Promise<DailyContentAdminResult<DailyContentAdminDTO>> {
  const admin = await requireAdmin(userId);
  if (!admin.ok) return admin;

  const parsed = saveDailyContentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { day, updatedAt, texts } = parsed.data;

  const data = { ...texts, reviewStatus: "pending", reviewedBy: null, reviewedAt: null };
  const rows = updatedAt
    ? await prisma.dailyContent.updateManyAndReturn({ where: sameVersion(day, updatedAt), data })
    : await prisma.dailyContent.createManyAndReturn({ data: [{ day, ...data }], skipDuplicates: true });
  if (rows.length === 0) return { ok: false, error: "changed" };
  return { ok: true, data: (await toDTOs(rows))[0] };
}

/** Approves or retires a day, recording who and when. A day with any open check cannot be approved. */
export async function reviewDailyContentImpl(
  userId: string,
  input: unknown,
): Promise<DailyContentAdminResult<DailyContentAdminDTO>> {
  const admin = await requireAdmin(userId);
  if (!admin.ok) return admin;

  const parsed = reviewDailyContentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { day, updatedAt, status } = parsed.data;

  const where = sameVersion(day, updatedAt);
  const row = await prisma.dailyContent.findFirst({ where });
  if (!row) return { ok: false, error: "changed" };
  if (status === "approved" && dailyContentIssues(row).length > 0) return { ok: false, error: "not_ready" };

  // The same version again: an edit saved since the check above must not be approved unseen.
  const rows = await prisma.dailyContent.updateManyAndReturn({
    where,
    data: { reviewStatus: status, reviewedBy: admin.data.userId, reviewedAt: new Date() },
  });
  if (rows.length === 0) return { ok: false, error: "changed" };
  return { ok: true, data: (await toDTOs(rows))[0] };
}
