// @vitest-environment jsdom
import type { AnyRouter } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isClarityPage } from "./monitoring";

const sdk = vi.hoisted(() => ({ init: vi.fn(), consentV2: vi.fn() }));
vi.mock("@microsoft/clarity", () => ({ default: sdk }));

describe("isClarityPage", () => {
  it("allows only the public marketing pages", () => {
    for (const p of ["/", "/features", "/pricing/", "/contact", "/privacy"]) expect(isClarityPage(p)).toBe(true);
    for (const p of ["/today", "/plan", "/welcome", "/settings", "/sign-in/x", "/quran/1", "/admin"]) expect(isClarityPage(p)).toBe(false);
  });
});

describe("Clarity consent", () => {
  const clarity = vi.fn();
  let navigate: (pathname: string) => void;

  /** A fresh page load at `path`. */
  async function load(path = "/") {
    vi.resetModules();
    window.history.replaceState(null, "", path);
    const consent = await import("./consent");
    const { startBrowserMonitoring } = await import("./monitoring");
    startBrowserMonitoring({
      subscribe: (_: string, cb: (e: unknown) => void) => {
        navigate = (pathname) => cb({ toLocation: { pathname } });
      },
    } as unknown as AnyRouter);
    await settle();
    return consent;
  }
  const settle = () => new Promise((r) => setTimeout(r, 30));

  beforeEach(() => {
    vi.stubEnv("VITE_CLARITY_PROJECT_ID", "test");
    vi.stubEnv("VITE_SENTRY_DSN", "");
    vi.stubEnv("PROD", true);
    localStorage.clear();
    document.documentElement.removeAttribute("data-app");
    vi.clearAllMocks();
    Object.assign(window, { clarity });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("loads nothing until allowed, then records without advertising cookies", async () => {
    const { setConsent, getConsentState } = await load();
    expect(getConsentState()).toBe("unset");
    expect(sdk.init).not.toHaveBeenCalled();
    setConsent("granted");
    await settle();
    expect(sdk.init).toHaveBeenCalledExactlyOnceWith("test");
    expect(sdk.consentV2).toHaveBeenCalledWith({ ad_Storage: "denied", analytics_Storage: "granted" });
  });

  it("remembers a yes on the next load, but not on an app page", async () => {
    localStorage.setItem("rp_cookie_consent", "granted");
    await load("/today");
    expect(sdk.init).not.toHaveBeenCalled();
    await load("/features");
    expect(sdk.init).toHaveBeenCalledOnce();
  });

  it("stops when the visitor leaves the public pages", async () => {
    localStorage.setItem("rp_cookie_consent", "granted");
    await load();
    navigate("/features");
    expect(clarity).not.toHaveBeenCalled();
    navigate("/today");
    expect(clarity).toHaveBeenCalledWith("stop", undefined);
  });

  it("stops and clears the cookies when consent is withdrawn", async () => {
    localStorage.setItem("rp_cookie_consent", "granted");
    document.cookie = "_clck=x; path=/";
    const { setConsent } = await load();
    setConsent("denied");
    expect(clarity).toHaveBeenCalledWith("consent", false);
    expect(clarity).toHaveBeenCalledWith("stop", undefined);
    expect(document.cookie).not.toContain("_clck");
  });

  it("never runs under Global Privacy Control or in the store apps, even after a yes", async () => {
    localStorage.setItem("rp_cookie_consent", "granted");
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    expect((await load()).getConsentState()).toBe("optedOut");
    vi.unstubAllGlobals();
    document.documentElement.setAttribute("data-app", "ios");
    expect((await load()).getConsentState()).toBe("off");
    expect(sdk.init).not.toHaveBeenCalled();
  });
});
