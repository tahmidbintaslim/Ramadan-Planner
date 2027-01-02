// Which settings screen is open over the page (src/components/settings/settings-popup.tsx shows it). A store, not a route:
// someone reading the Quran changes a setting and is still on the same ayah. /settings stays as a page for links from outside.
import { useSyncExternalStore, type MouseEvent } from "react";

export const SETTINGS_SECTION_TITLES = {
  "prayer-times": ["calc", "sectionTitle"],
  account: ["settings", "account"],
  about: ["settings", "about"],
} as const;
export type SettingsSectionId = keyof typeof SETTINGS_SECTION_TITLES;
export const isSettingsSection = (id: string): id is SettingsSectionId => Object.hasOwn(SETTINGS_SECTION_TITLES, id);

/** "list" is the first screen. */
export type PopupScreen = "list" | "reminders" | SettingsSectionId;

/** The popup's screen for a settings link, or null when the link is a page of its own. */
export function popupScreen(href: string): PopupScreen | null {
  if (href === "/settings") return "list";
  if (href === "/reminders") return "reminders";
  const id = href.startsWith("/settings/") ? href.slice("/settings/".length) : "";
  return isSettingsSection(id) ? id : null;
}

let state: { open: boolean; screen: PopupScreen } = { open: false, screen: "list" };
const listeners = new Set<() => void>();
const set = (next: typeof state) => {
  state = next;
  listeners.forEach((l) => l());
};
const CLOSED = state;

export const openSettings = (screen: PopupScreen = "list") => set({ open: true, screen });
/** The screen stays until the closing animation is over. */
export const closeSettings = () => state.open && set({ ...state, open: false });
export function useSettingsPopup() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => CLOSED,
  );
}

/** For a link to settings: opens the popup instead. A new-tab click, and a click on the settings page itself, stay a link. */
export function settingsLinkClick(e: MouseEvent<HTMLAnchorElement>) {
  const screen = popupScreen(e.currentTarget.pathname);
  if (!screen || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || popupScreen(window.location.pathname)) return;
  e.preventDefault();
  openSettings(screen);
}
