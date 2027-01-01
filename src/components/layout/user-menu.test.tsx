// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";

const calls = vi.hoisted(() => [] as unknown[]);
vi.mock("@clerk/tanstack-react-start", () => ({
  useClerk: () => ({ signOut: async () => void calls.push("signOut"), openUserProfile: () => void calls.push("profile") }),
  useUser: () => ({ user: { imageUrl: "https://img.clerk.com/x" } }),
}));
vi.mock("@/lib/sign-out-cleanup", () => ({ clearPersonalDeviceData: async () => void calls.push("clear") }));
vi.mock("@/components/shared/link", () => ({ Link: (p: AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...p} /> }));
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => ({ user: { id: "u", email: "a@example.com" }, isGuest: false, loading: false }) }));
const rules = vi.hoisted(() => ({ list: [] as { id: string; type: string; enabled: boolean }[], online: true }));
vi.mock("@/actions/planner", () => ({
  listReminderRulesAction: async () => (rules.online ? { ok: true, data: rules.list } : { ok: false, error: "offline" }),
  updateReminderRuleAction: async (r: { id: string; enabled: boolean }) => (calls.push(`${r.id} ${r.enabled ? "on" : "off"}`), { ok: true, data: r }),
  getUserProfileAction: async () => ({ ok: true, data: { displayName: "Rafi", timezone: "Asia/Dhaka", locationLabel: "x", latitude: 23.8103, longitude: 90.4125 } }),
  updateUserProfileAction: async (input: unknown) => (calls.push(input), { ok: true }),
}));
vi.mock("@/components/settings/newsletter", () => ({ NewsletterRow: () => null }));
vi.mock("@/components/today/guest-import-card", () => ({ GuestImportCard: () => null }));
vi.mock("@/components/settings/account-data-rows", () => ({ AccountDataRows: () => null }));

import { AccountScreen } from "@/components/settings/account-screen";
import { UserMenu } from "./user-menu";

afterEach(cleanup);

it("the account picture opens the account screen", () => {
  render(<WithIntl><UserMenu /></WithIntl>);
  expect(screen.getByRole("link", { name: "অ্যাকাউন্ট" })).toHaveAttribute("href", "/settings/account");
});

it("the account screen saves the name alone, opens the security window, and clears the device before signing out", async () => {
  render(<WithIntl><AccountScreen /></WithIntl>);
  const save = screen.getByRole("button", { name: "সংরক্ষণ করুন" });
  await waitFor(() => expect(save).toBeEnabled());
  fireEvent.click(save);
  await waitFor(() => expect(calls).toEqual([{ displayName: "Rafi" }]));
  fireEvent.click(screen.getByRole("button", { name: "ইমেইল, পাসওয়ার্ড ও নিরাপত্তা" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "সাইন আউট" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "সাইন আউট" }));
  await waitFor(() => expect(calls.slice(1)).toEqual(["profile", "clear", "signOut"]));
});

it("signing out during a pause first switches the paused reminders on again, and says so when it cannot", async () => {
  localStorage.setItem("rp_pause", JSON.stringify({ paused: true, fasts: 0 }));
  localStorage.setItem("rp_pause_reminders", JSON.stringify({ ids: ["asr"], applied: "account" }));
  rules.list = [{ id: "asr", type: "asr", enabled: false }];
  rules.online = false;
  calls.length = 0;
  render(<WithIntl><AccountScreen /></WithIntl>);
  const out = screen.getByRole("button", { name: "সাইন আউট" });
  await waitFor(() => expect(out).toBeEnabled());
  fireEvent.click(out);
  expect(await screen.findByText(/বিরতিতে থাকা রিমাইন্ডারগুলো/)).toBeInTheDocument();
  expect(calls).toEqual([]);
  rules.online = true;
  await waitFor(() => expect(out).toBeEnabled());
  fireEvent.click(out);
  await waitFor(() => expect(calls).toEqual(["asr on", "clear", "signOut"]));
});
