import { beforeEach, describe, expect, it, vi } from "vitest";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const NOBODY = "33333333-3333-4333-8333-333333333333";

const m = vi.hoisted(() => ({
  prisma: {
    dailyContent: { findMany: vi.fn(), findFirst: vi.fn(), updateManyAndReturn: vi.fn(), createManyAndReturn: vi.fn() },
    adminUser: { findUnique: vi.fn() },
    userProfile: { findMany: vi.fn() },
  },
  getAppAuthUser: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/lib/auth/server", () => ({ getAppAuthUser: m.getAppAuthUser }));

import { DAILY_TEXT_FIELDS, type DailyTexts } from "@/actions/daily-content-admin-schemas";
import { listDailyContentImpl, reviewDailyContentImpl, saveDailyContentImpl } from "./daily-content-admin-impl";

const SEEN = "2026-12-20T10:00:00.123Z";
// Not religious texts: neutral stand-ins that pass the mechanical checks.
const texts = Object.fromEntries(DAILY_TEXT_FIELDS.map((f) => [f, `text ${f}`])) as DailyTexts;
texts.ayahRef = "2:183";
texts.hadithRef = "Collection 38";
const row = {
  id: "r", day: 3, ...texts, checklistTemplate: [],
  reviewStatus: "pending", reviewedBy: null as string | null, reviewedAt: null as Date | null,
  createdAt: new Date(SEEN), updatedAt: new Date(SEEN),
};
const version = { day: 3, updatedAt: { gte: new Date(SEEN), lt: new Date("2026-12-20T10:00:00.124Z") } };

const signIn = (id: string | null) =>
  m.getAppAuthUser.mockResolvedValue(id && { id, clerkId: "user_x", email: null, emailVerified: false });

beforeEach(() => {
  for (const model of Object.values(m.prisma)) for (const fn of Object.values(model)) fn.mockReset();
  m.prisma.adminUser.findUnique.mockImplementation(async ({ where }: { where: { userId: string } }) =>
    where.userId === ADMIN ? { userId: ADMIN } : null,
  );
  m.prisma.userProfile.findMany.mockResolvedValue([]);
  signIn(ADMIN);
});

describe("admin rights, on every call", () => {
  const calls = {
    list: (id: string) => listDailyContentImpl(id),
    save: (id: string) => saveDailyContentImpl(id, { day: 3, updatedAt: SEEN, texts }),
    review: (id: string) => reviewDailyContentImpl(id, { day: 3, updatedAt: SEEN, status: "approved" }),
  };
  it.each(Object.entries(calls))("%s: refused before the texts are touched", async (_name, call) => {
    signIn(NOBODY);
    expect(await call(NOBODY)).toEqual({ ok: false, error: "forbidden" });
    signIn(null);
    expect(await call(ADMIN)).toEqual({ ok: false, error: "unauthorized" });
    for (const fn of Object.values(m.prisma.dailyContent)) expect(fn).not.toHaveBeenCalled();
  });
});

describe("listDailyContentImpl", () => {
  it("returns 30 days, empty and pending where there is no row, with the reviewer's name or id", async () => {
    m.prisma.dailyContent.findMany.mockResolvedValue([
      { ...row, reviewStatus: "approved", reviewedBy: ADMIN, reviewedAt: new Date(SEEN) },
      { ...row, day: 5, reviewStatus: "retired", reviewedBy: NOBODY, reviewedAt: new Date(SEEN) },
    ]);
    m.prisma.userProfile.findMany.mockResolvedValue([{ id: ADMIN, displayName: "Reviewer" }]);
    const res = await listDailyContentImpl(ADMIN);
    if (!res.ok) throw new Error(res.error);
    expect(res.data.map((d) => d.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(res.data[2]).toEqual({
      day: 3, texts, reviewStatus: "approved", reviewedBy: "Reviewer", reviewedAt: SEEN, updatedAt: SEEN,
    });
    expect(res.data[4].reviewedBy).toBe(NOBODY);
    expect(res.data[0]).toMatchObject({ reviewStatus: "pending", updatedAt: null });
  });
});

describe("saveDailyContentImpl", () => {
  it("makes the day pending again and clears the old review", async () => {
    m.prisma.dailyContent.updateManyAndReturn.mockResolvedValue([row]);
    const res = await saveDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, texts });
    expect(res).toMatchObject({ ok: true, data: { day: 3, reviewStatus: "pending" } });
    expect(m.prisma.dailyContent.updateManyAndReturn).toHaveBeenCalledWith({
      where: version,
      data: { ...texts, reviewStatus: "pending", reviewedBy: null, reviewedAt: null },
    });
  });

  it("creates a missing day as pending", async () => {
    m.prisma.dailyContent.createManyAndReturn.mockResolvedValue([row]);
    expect(await saveDailyContentImpl(ADMIN, { day: 3, updatedAt: null, texts })).toMatchObject({ ok: true });
    expect(m.prisma.dailyContent.createManyAndReturn.mock.calls[0][0].data[0]).toMatchObject({ day: 3, reviewStatus: "pending" });
  });

  it("refuses a stale version and a status smuggled into the input", async () => {
    m.prisma.dailyContent.updateManyAndReturn.mockResolvedValue([]);
    expect(await saveDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, texts })).toEqual({ ok: false, error: "changed" });
    m.prisma.dailyContent.updateManyAndReturn.mockClear();
    for (const bad of [
      { day: 31, updatedAt: SEEN, texts },
      { day: 3, updatedAt: SEEN, texts, reviewStatus: "approved" },
      { day: 3, updatedAt: SEEN, texts: { ...texts, reviewStatus: "approved" } },
    ]) expect(await saveDailyContentImpl(ADMIN, bad)).toEqual({ ok: false, error: "invalid_input" });
    expect(m.prisma.dailyContent.updateManyAndReturn).not.toHaveBeenCalled();
  });
});

describe("reviewDailyContentImpl", () => {
  it("approves a complete day, recording the signed-in admin and the time", async () => {
    m.prisma.dailyContent.findFirst.mockResolvedValue(row);
    m.prisma.dailyContent.updateManyAndReturn.mockResolvedValue([{ ...row, reviewStatus: "approved", reviewedBy: ADMIN, reviewedAt: new Date() }]);
    expect(await reviewDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, status: "approved" })).toMatchObject({
      ok: true, data: { reviewStatus: "approved", reviewedBy: ADMIN },
    });
    expect(m.prisma.dailyContent.updateManyAndReturn).toHaveBeenCalledWith({
      where: version,
      data: { reviewStatus: "approved", reviewedBy: ADMIN, reviewedAt: expect.any(Date) },
    });
  });

  it.each([
    ["no ayah reference", { ayahRef: "" }],
    ["a surah without the ayah", { ayahRef: "2" }],
    ["a hadith without its number", { hadithRef: "Collection" }],
    ["no source", { sourceNote: null }],
    ["the old placeholder text", { ayahEn: "Day 3: something" }],
  ])("never approves %s, but can retire it", async (_name, over) => {
    m.prisma.dailyContent.findFirst.mockResolvedValue({ ...row, ...over });
    m.prisma.dailyContent.updateManyAndReturn.mockResolvedValue([{ ...row, ...over, reviewStatus: "retired" }]);
    expect(await reviewDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, status: "approved" })).toEqual({ ok: false, error: "not_ready" });
    expect(m.prisma.dailyContent.updateManyAndReturn).not.toHaveBeenCalled();
    expect(await reviewDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, status: "retired" })).toMatchObject({ ok: true });
  });

  it("does not approve a version the admin did not see", async () => {
    m.prisma.dailyContent.findFirst.mockResolvedValue(null);
    expect(await reviewDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, status: "approved" })).toEqual({ ok: false, error: "changed" });
    m.prisma.dailyContent.findFirst.mockResolvedValue(row);
    m.prisma.dailyContent.updateManyAndReturn.mockResolvedValue([]);
    expect(await reviewDailyContentImpl(ADMIN, { day: 3, updatedAt: SEEN, status: "approved" })).toEqual({ ok: false, error: "changed" });
  });
});
