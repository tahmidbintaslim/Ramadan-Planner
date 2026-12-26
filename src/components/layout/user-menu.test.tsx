// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { WithIntl } from "@/components/prayer/test-utils";

const calls = vi.hoisted(() => [] as string[]);
vi.mock("@clerk/tanstack-react-start", () => ({
  useClerk: () => ({ signOut: async () => void calls.push("signOut") }),
  UserButton: Object.assign(({ children }: { children?: ReactNode }) => <div>{children}</div>, {
    MenuItems: ({ children }: { children: ReactNode }) => <>{children}</>,
    Action: ({ label, onClick }: { label: string; onClick?: () => void }) => <button onClick={onClick}>{label}</button>,
  }),
}));
vi.mock("@/lib/sign-out-cleanup", () => ({ clearPersonalDeviceData: async () => void calls.push("clear") }));

import { UserMenu } from "./user-menu";

it("signing out from the avatar menu first clears this person's data from the device", async () => {
  render(<WithIntl><UserMenu /></WithIntl>);
  fireEvent.click(screen.getByText("সাইন আউট"));
  await waitFor(() => expect(calls).toEqual(["clear", "signOut"]));
});
