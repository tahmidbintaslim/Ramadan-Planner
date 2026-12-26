// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";

const m = vi.hoisted(() => ({ auth: { isGuest: false, loading: false }, importGuestRecords: vi.fn() }));
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => m.auth }));
vi.mock("@/hooks/use-shell-day", () => {
  const season = { phase: "before", month: { year: 1448, startISO: "2027-02-09", days: 30 }, day: null, daysLeft: 45 };
  return { useRamadanSeason: () => season };
});
vi.mock("@/lib/guest-import", async (original) => ({ ...(await original<object>()), importGuestRecords: m.importGuestRecords }));
import { GuestImportCard } from "./guest-import-card";

const show = () => render(<WithIntl locale="en"><GuestImportCard /></WithIntl>);
const card = () => screen.queryByTestId("guest-import");
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("rp_plan_tasks", JSON.stringify([{ id: "a", title: "Charity", isDone: false, dueDate: null, sortOrder: 0 }]));
  m.auth = { isGuest: false, loading: false };
});
afterEach(cleanup);

it("asks only someone signed in, and only when the device holds records", () => {
  m.auth = { isGuest: true, loading: false };
  show();
  expect(card()).toBeNull();
  cleanup();
  m.auth = { isGuest: false, loading: false };
  show();
  expect(card()).toBeInTheDocument();
  cleanup();
  localStorage.clear();
  show();
  expect(card()).toBeNull();
});

it("'Not now' closes it for good and moves nothing", () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "Not now" }));
  expect(card()).toBeNull();
  cleanup();
  show();
  expect(card()).toBeNull();
  expect(m.importGuestRecords).not.toHaveBeenCalled();
});

it("says so when not everything was added, after the reload too, and can try again", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  m.importGuestRecords.mockResolvedValue(false);
  show();
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  expect(await screen.findByText(/Not everything was added/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();
  cleanup();
  show();
  expect(await screen.findByText(/Not everything was added/)).toBeInTheDocument();
});
