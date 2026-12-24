// The visitor's choice about Microsoft Clarity, the only part of the site that sets analytics cookies
// (src/lib/monitoring.ts). Nothing loads before "granted"; the choice is made in the cookie banner and can be
// changed on /privacy#recordings.
export type Consent = "granted" | "denied";
/** What the banner and /privacy show. "off": Clarity can never run here, so there is nothing to ask. */
export type ConsentState = Consent | "unset" | "optedOut" | "off";

const KEY = "rp_cookie_consent";
const listeners = new Set<() => void>();
// Holds the choice for this visit when the browser blocks storage.
let memory: Consent | null = null;

/** Do Not Track or Global Privacy Control. */
export function trackingOptedOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

function stored(): Consent | null {
  try {
    const value = localStorage.getItem(KEY);
    if (value === "granted" || value === "denied") return value;
  } catch {
    // Storage blocked: fall through to this visit's choice.
  }
  return memory;
}

export function getConsentState(): ConsentState {
  // The store apps never record, so their privacy answers stay simple.
  if (!import.meta.env.VITE_CLARITY_PROJECT_ID || document.documentElement.hasAttribute("data-app")) return "off";
  if (trackingOptedOut()) return "optedOut";
  return stored() ?? "unset";
}

export function setConsent(choice: Consent): void {
  memory = choice;
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Kept in memory for this visit.
  }
  listeners.forEach((notify) => notify());
}

export function subscribeConsent(notify: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    memory = null; // another tab changed or cleared the choice
    notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}
