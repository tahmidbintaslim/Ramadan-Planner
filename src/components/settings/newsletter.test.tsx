// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";

const m = vi.hoisted(() => ({
  user: { publicMetadata: {} as Record<string, unknown>, reload: vi.fn() },
  set: vi.fn(),
}));
vi.mock("@clerk/tanstack-react-start", () => ({ useUser: () => ({ user: m.user }) }));
vi.mock("@/actions/account", () => ({ setNewsletterAction: m.set }));
vi.mock("@/lib/account-wall", () => ({ accountRequired: () => import.meta.env.VITE_ACCOUNT_REQUIRED === "true" }));
import { NewsletterRow } from "./newsletter";

const show = () => render(<WithIntl locale="en"><NewsletterRow /></WithIntl>);
beforeEach(() => {
  vi.stubEnv("VITE_ACCOUNT_REQUIRED", "true");
  m.user.publicMetadata = {};
  m.set.mockReset().mockResolvedValue({ ok: true, data: null });
  m.user.reload.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

it("shows nothing while accounts are optional", () => {
  vi.stubEnv("VITE_ACCOUNT_REQUIRED", "");
  show();
  expect(screen.queryByRole("switch")).toBeNull();
});

it("starts off and saves only what was tapped", async () => {
  show();
  expect(screen.getByRole("switch", { name: "Newsletter" })).not.toBeChecked();
  expect(m.set).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("switch", { name: "Newsletter" }));
  await waitFor(() => expect(m.user.reload).toHaveBeenCalled());
  expect(m.set).toHaveBeenCalledExactlyOnceWith(true);
  cleanup();
  m.user.publicMetadata = { newsletter: { optedIn: true } };
  show();
  fireEvent.click(screen.getByRole("switch", { name: "Newsletter" }));
  await waitFor(() => expect(m.set).toHaveBeenLastCalledWith(false));
});

it("says so when saving failed", async () => {
  m.set.mockResolvedValue({ ok: false, error: "request_failed" });
  render(<WithIntl locale="en"><NewsletterRow /></WithIntl>);
  fireEvent.click(screen.getByRole("switch", { name: "Newsletter" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("wasn't saved");
});
