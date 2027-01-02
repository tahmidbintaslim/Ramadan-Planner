import type { ComponentType } from "react";
import { BookOpenText, CalendarClock, CalendarHeart, House, LayoutGrid, ListChecks, Settings, ShieldCheck, SunMedium } from "lucide-react";
import { isHiddenPath } from "@/config/features";
import { DuaIcon, HadithIcon, KaabaIcon, ZakatIcon } from "@/components/icons/islamic-icons";

// One list of app destinations for the tab bar, the "More" sheet and the sidebar. UI destinations use lucide
// (stroke 1.75, as in Figma page 10); Islamic tools keep the founder's Hugeicons Islamic set.

export type NavIcon = ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;

export type NavLabelKey =
  | "home"
  | "today"
  | "todayShort"
  | "timetable"
  | "timetableShort"
  | "plan"
  | "planShort"
  | "quran"
  | "quranShort"
  | "duas"
  | "zakat"
  | "qibla"
  | "hadith"
  | "settings"
  | "progress"
  | "admin";

export interface NavItem {
  href: string;
  icon: NavIcon;
  /** The feature's name (More sheet, page titles). */
  labelKey: NavLabelKey;
  /** The short label (tab bar and sidebar); defaults to `labelKey`. */
  shortKey?: NavLabelKey;
  /** Shown only to admins (see useIsAdmin). */
  adminOnly?: boolean;
}

/** lucide glyphs are drawn at stroke 1.75 (Figma v4 icons); the Hugeicons set keeps its own 1.5. */
export const LUCIDE_STROKE = 1.75;

// The Ramadan timetable screen (public, inside the app shell).
export const TIMETABLE_HREF = "/timetable";
export const SETTINGS_HREF = "/settings";

/** The four primary destinations (tab bar items 1–4; the fifth tab opens the More sheet). */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/today", icon: SunMedium, labelKey: "today", shortKey: "todayShort" },
  { href: TIMETABLE_HREF, icon: CalendarClock, labelKey: "timetable", shortKey: "timetableShort" },
  { href: "/plan", icon: ListChecks, labelKey: "plan", shortKey: "planShort" },
  { href: "/quran", icon: BookOpenText, labelKey: "quran", shortKey: "quranShort" },
];

/** The fifth tab (opens the More sheet). */
export const MORE_ICON: NavIcon = LayoutGrid;

/** The "Worship" group of the sidebar and the More sheet. Features switched off in src/config/features.ts are left out. */
export const WORSHIP_NAV: NavItem[] = ([] as NavItem[]).concat([
  { href: "/progress", icon: CalendarHeart, labelKey: "progress" },
  { href: "/duas", icon: DuaIcon, labelKey: "duas" },
  { href: "/qibla", icon: KaabaIcon, labelKey: "qibla" },
  { href: "/zakat", icon: ZakatIcon, labelKey: "zakat" },
  { href: "/hadith", icon: HadithIcon, labelKey: "hadith" },
]).filter((item) => !isHiddenPath(item.href));

/** The homepage and the app's own pages: the sidebar's foot and the end of the More sheet. */
export const APP_NAV: NavItem[] = [
  { href: "/", icon: House, labelKey: "home" },
  { href: SETTINGS_HREF, icon: Settings, labelKey: "settings" },
  { href: "/admin", icon: ShieldCheck, labelKey: "admin", adminOnly: true },
];

/** Everything behind the fifth tab. */
export const SECONDARY_NAV: NavItem[] = [...WORSHIP_NAV, ...APP_NAV];

/** Pages without a menu entry of their own, by the item they belong to. */
const ALSO_UNDER: Record<string, RegExp> = {
  // The district timetables.
  [TIMETABLE_HREF]: /^\/sehri-iftar(\/|$)/,
  // The other tab of the duas page.
  "/duas": /^\/tasbih(\/|$)/,
  // Rows of the settings list.
  [SETTINGS_HREF]: /^\/(reminders|support)(\/|$)/,
};

/** Active when the path is the item's path or below it (hash-only links never match). */
export function isNavActive(pathname: string, href: string): boolean {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`) || (ALSO_UNDER[href]?.test(pathname) ?? false);
}
