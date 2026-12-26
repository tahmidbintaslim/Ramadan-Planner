// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";
import { DAILY_TEXT_FIELDS, type DailyContentAdminDTO, type DailyTexts } from "@/actions/daily-content-admin-schemas";

const a = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), review: vi.fn() }));
vi.mock("@/actions/daily-content-admin", () => ({
  listDailyContentAction: a.list,
  saveDailyContentAction: a.save,
  reviewDailyContentAction: a.review,
}));
// The page gate pulls in the other admin screen and its server modules; only the list is under test.
vi.mock("@/components/admin/announcements-admin-page", () => ({ AdminGate: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { DailyContentAdmin } from "./daily-content-admin";

const SEEN = "2026-12-20T10:00:00.123Z";
const texts = (over: Partial<DailyTexts> = {}): DailyTexts => ({
  ...(Object.fromEntries(DAILY_TEXT_FIELDS.map((f) => [f, `text ${f}`])) as DailyTexts),
  ayahRef: "2:183",
  hadithRef: "Collection 38",
  ...over,
});
const day = (n: number, over: Partial<DailyContentAdminDTO> = {}): DailyContentAdminDTO => ({
  day: n, texts: texts(), reviewStatus: "pending", reviewedBy: null, reviewedAt: null, updatedAt: SEEN, ...over,
});

beforeEach(() => {
  a.list.mockResolvedValue({
    ok: true,
    data: Array.from({ length: 30 }, (_, i) =>
      i === 0 ? day(1, { texts: texts({ hadithRef: "Collection" }) })
      : i === 1 ? day(2, { reviewStatus: "approved", reviewedBy: "Reviewer", reviewedAt: SEEN })
      : day(i + 1),
    ),
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function openDay(n: number, locale: "bn" | "en" = "en") {
  render(<WithIntl locale={locale}><DailyContentAdmin /></WithIntl>);
  const card = await screen.findByTestId(`day-${n}`);
  fireEvent.click(card.querySelector("button[aria-expanded]")!);
  return within(card);
}

describe("daily texts review", () => {
  it("lists 30 days with counts in Bengali digits", async () => {
    await openDay(3, "bn");
    expect(screen.getAllByTestId(/^day-\d+$/)).toHaveLength(30);
    expect(screen.getByTestId("review-counts")).toHaveTextContent("অনুমোদিত ১ · যাচাই বাকি ২৯ · সরানো ০");
  });

  it("does not offer approval while a reference is incomplete, and says why", async () => {
    const card = await openDay(1);
    expect(card.getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(card.getByText(/add the hadith number/)).toBeInTheDocument();
  });

  it("approves the version on screen", async () => {
    a.review.mockResolvedValue({ ok: true, data: day(3, { reviewStatus: "approved", reviewedBy: "Reviewer", reviewedAt: SEEN }) });
    const card = await openDay(3);
    fireEvent.click(card.getByRole("button", { name: "Approve" }));
    expect(await card.findByText(/Approved by Reviewer/)).toBeInTheDocument();
    expect(a.review).toHaveBeenCalledWith({ day: 3, updatedAt: SEEN, status: "approved" });
  });

  it("warns before changing an approved day, saves it and shows it as to review", async () => {
    a.save.mockImplementation(async (input) => ({ ok: true, data: day(2, { texts: input.texts }) }));
    const card = await openDay(2);
    fireEvent.click(card.getByRole("button", { name: "Edit" }));
    expect(card.getByText(/needs a new review/)).toBeInTheDocument();
    const save = card.getByRole("button", { name: "Save for review" });
    expect(save).toBeDisabled();
    fireEvent.change(card.getByLabelText("Task (English)"), { target: { value: "new task" } });
    fireEvent.click(save);
    expect(await card.findByText("To review")).toBeInTheDocument();
    expect(a.save).toHaveBeenCalledWith({ day: 2, updatedAt: SEEN, texts: texts({ dayTaskEn: "new task" }) });
  });

  it("keeps typed text when saving fails", async () => {
    a.save.mockResolvedValue({ ok: false, error: "changed" });
    const card = await openDay(3);
    fireEvent.click(card.getByRole("button", { name: "Edit" }));
    fireEvent.change(card.getByLabelText("Task (English)"), { target: { value: "new task" } });
    fireEvent.click(card.getByRole("button", { name: "Save for review" }));
    expect(await card.findByRole("alert")).toHaveTextContent("Someone else changed this day");
    expect(card.getByLabelText("Task (English)")).toHaveValue("new task");
    fireEvent.click(card.getByRole("button", { name: "Reload" }));
    await waitFor(() => expect(a.list).toHaveBeenCalledTimes(2));
  });

  it("offers a retry when loading fails", async () => {
    a.list.mockResolvedValueOnce({ ok: false, error: "request_failed" });
    render(<WithIntl locale="en"><DailyContentAdmin /></WithIntl>);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("day-1")).toBeInTheDocument();
  });
});
