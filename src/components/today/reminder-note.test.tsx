// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PERMISSION_EVENT } from "@/components/reminders/use-guest-local-reminders";

const auth = vi.hoisted(() => ({ isGuest: false }));
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => auth }));
vi.mock("@/i18n/use-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/components/shared/link", () => ({
  Link: ({ children, ...rest }: React.ComponentProps<"a">) => <a {...rest}>{children}</a>,
}));
const push = vi.hoisted(() => ({ hasPushSubscription: vi.fn(async () => false) }));
vi.mock("@/lib/push-subscribe", () => push);

import { ReminderNote } from "./reminder-note";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("signed in, allowed but not subscribed: says notifications are off, until this browser is subscribed", async () => {
  vi.stubGlobal("Notification", { permission: "granted" });
  render(<ReminderNote />);
  expect((await screen.findByTestId("reminder-note")).textContent).toContain("pushOffShort");
  push.hasPushSubscription.mockResolvedValue(true);
  act(() => void window.dispatchEvent(new Event(PERMISSION_EVENT)));
  await waitFor(() => expect(screen.queryByTestId("reminder-note")).toBeNull());
});

it("signed in and not allowed: says notifications are off at once", () => {
  vi.stubGlobal("Notification", { permission: "default" });
  render(<ReminderNote />);
  expect(screen.getByTestId("reminder-note").textContent).toContain("pushOffShort");
});
