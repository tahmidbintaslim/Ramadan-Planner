// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  user: null as { id: string } | null,
  invalidate: vi.fn(),
  saveAccountPlace: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ invalidate: m.invalidate }) }));
vi.mock("@/components/providers/auth-provider", () => ({ useAuth: () => ({ user: m.user }) }));
vi.mock("@/i18n/use-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("@/lib/place-seed", () => ({ usePlaceSeed: () => null }));
vi.mock("@/lib/account-place", () => ({ saveAccountPlace: m.saveAccountPlace }));
vi.mock("sonner", () => ({ toast: { error: m.error } }));

import { districtById } from "@/lib/districts";
import { defaultLocation, locationFromDistrict, writeStoredLocation } from "@/lib/user-location";
import { useFillAccountPlace, usePlaceSaved } from "./use-place-saved";

const sylhet = locationFromDistrict(districtById("sylhet")!);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  m.user = null;
  m.saveAccountPlace.mockResolvedValue(true);
});

describe("usePlaceSaved", () => {
  it("a guest's place stays on the device; the language is read again for it", () => {
    renderHook(() => usePlaceSaved()).result.current(sylhet);
    expect(m.saveAccountPlace).not.toHaveBeenCalled();
    expect(m.invalidate).toHaveBeenCalledTimes(1);
  });

  it("signed in, the place goes to the account, and a failure is shown", async () => {
    m.user = { id: "u1" };
    m.saveAccountPlace.mockResolvedValue(false);
    renderHook(() => usePlaceSaved()).result.current(sylhet);
    expect(m.saveAccountPlace).toHaveBeenCalledWith(sylhet, "en", undefined);
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("accountPlaceFailed"));
  });

  it("first use of a device keeps the place the account has", () => {
    m.user = { id: "u1" };
    renderHook(() => usePlaceSaved()).result.current(sylhet, { onlyIfUnset: true });
    expect(m.saveAccountPlace).toHaveBeenCalledWith(sylhet, "en", { onlyIfUnset: true });
  });

  it("skipping the place changes nothing", () => {
    m.user = { id: "u1" };
    renderHook(() => usePlaceSaved()).result.current(defaultLocation());
    expect(m.saveAccountPlace).not.toHaveBeenCalled();
    expect(m.invalidate).not.toHaveBeenCalled();
  });
});

describe("useFillAccountPlace", () => {
  it("offers a guest's place to the account once after sign-in", async () => {
    writeStoredLocation(sylhet);
    renderHook(() => useFillAccountPlace());
    expect(m.saveAccountPlace).not.toHaveBeenCalled();
    m.user = { id: "u1" };
    const { unmount } = renderHook(() => useFillAccountPlace());
    await waitFor(() => expect(localStorage.getItem("rp_account_place_checked")).toBe("u1"));
    expect(m.saveAccountPlace).toHaveBeenCalledWith(sylhet, "en", { onlyIfUnset: true });
    unmount();
    await act(async () => void renderHook(() => useFillAccountPlace()));
    expect(m.saveAccountPlace).toHaveBeenCalledTimes(1);
  });
});
