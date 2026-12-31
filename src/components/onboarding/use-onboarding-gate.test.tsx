// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ navigate }) }));

import { useOnboardingGate } from "./use-onboarding-gate";

beforeEach(() => navigate.mockClear());
afterEach(() => {
  localStorage.clear();
  document.cookie = "__client_uat=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
});

describe("useOnboardingGate", () => {
  it("clears at once with a stored location", () => {
    localStorage.setItem("rp_location", JSON.stringify({ v: 1, kind: "default", districtId: "dhaka", lat: 23.81, lng: 90.41, tz: "Asia/Dhaka" }));
    const { result } = renderHook(() => useOnboardingGate());
    expect(result.current).toBe("clear");
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each(["", "0", "1730600000"])("without one it asks for the place, signed in or not (session cookie: %j)", (uat) => {
    if (uat) document.cookie = `__client_uat=${uat}; path=/`;
    const { result } = renderHook(() => useOnboardingGate());
    expect(result.current).toBe("onboard");
    expect(navigate).toHaveBeenCalledWith({ to: "/welcome", replace: true });
  });

  it("blocked storage never asks: the answer could not be kept, so it would ask forever", () => {
    const blocked = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const { result } = renderHook(() => useOnboardingGate());
    expect(result.current).toBe("clear");
    expect(navigate).not.toHaveBeenCalled();
    blocked.mockRestore();
  });
});
