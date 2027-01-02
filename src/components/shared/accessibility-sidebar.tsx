"use client";

import { useCallback, useSyncExternalStore, useEffect } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { useTheme } from "next-themes";
import {
  ClockIcon,
  ComputerIcon,
  DhuhrIcon,
  IshaIcon,
  MinusIcon,
  PlusIcon,
  ResetIcon,
} from "@/components/icons/islamic-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatLocalizedNumber } from "@/lib/locale-number";

// Text size and theme (incl. Auto), shown at the top of Settings (the popup every gear opens, and the page). The stored
// font size is applied on every page by <AccessibilitySidebar /> in the root.

export const FONT_SIZE_KEY = "ramadan-planner-font-size";
const FONT_SIZE_EVENT = "rp:font-size";
export const DEFAULT_FONT_SIZE = 100;
export const MIN_FONT_SIZE = 80;
export const MAX_FONT_SIZE = 150;
const STEP = 5;

function applyFontSize(size: number) {
  if (typeof document === "undefined") return;
  document.documentElement.style.fontSize = `${size}%`;
  document.body.style.fontSize = "1rem";
}

/** Used when localStorage is unavailable: the size then lasts for this page session. */
let memoryFontSize: number | null = null;

/** The stored font size (percent), or the default when missing or out of range. */
export function readFontSize(): number {
  if (memoryFontSize !== null) return memoryFontSize;
  try {
    const size = Number.parseInt(localStorage.getItem(FONT_SIZE_KEY) ?? "", 10);
    return size >= MIN_FONT_SIZE && size <= MAX_FONT_SIZE ? size : DEFAULT_FONT_SIZE;
  } catch {
    return DEFAULT_FONT_SIZE;
  }
}

function subscribeFontSize(onChange: () => void) {
  window.addEventListener(FONT_SIZE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FONT_SIZE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Font size shared by every control instance (localStorage + an in-page event). */
export function useFontSize(): [number, (size: number) => void] {
  const size = useSyncExternalStore(subscribeFontSize, readFontSize, () => DEFAULT_FONT_SIZE);
  const set = useCallback((next: number) => {
    const clamped = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, next));
    try {
      localStorage.setItem(FONT_SIZE_KEY, String(clamped));
      memoryFontSize = null;
    } catch {
      // Storage unavailable: readFontSize falls back to this, so every control stays in step.
      memoryFontSize = clamped;
    }
    window.dispatchEvent(new Event(FONT_SIZE_EVENT));
  }, []);
  return [size, set];
}

/** The controls themselves: font size and theme (Light / Night / System / Auto). */
export function AccessibilityControls({ className }: { className?: string }) {
  const t = useTranslations("accessibility");
  const locale = useLocale();
  const { theme, setTheme } = useTheme();
  const [fontSize, setFontSize] = useFontSize();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const themeOptions = [
    { value: "light" as const, icon: DhuhrIcon, label: t("light") },
    { value: "dark" as const, icon: IshaIcon, label: t("dark") },
    { value: "system" as const, icon: ComputerIcon, label: t("system") },
    { value: "auto" as const, icon: ClockIcon, label: t("auto") },
  ];

  return (
    <div className={cn("space-y-4", className)}>
      <div className="space-y-2">
        <p id="theme-label" className="rp-small text-rp-muted">{t("theme")}</p>
        {/* Four across, or two when the text is large. */}
        <div role="group" aria-labelledby="theme-label" className="grid grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))] gap-2">
          {themeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setTheme(option.value)}
              aria-pressed={mounted ? theme === option.value : undefined}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center gap-1 rounded-rp-input border px-1 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
                mounted && theme === option.value
                  ? "border-rp-accent bg-rp-live text-rp-on-live"
                  : "border-rp-input bg-rp-accent-tint text-rp-ink hover:text-rp-accent",
              )}
            >
              <option.icon size={20} aria-hidden />
              <span className="rp-caption">{option.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="rp-row min-w-min flex-1 text-rp-ink">{t("fontSize")}</p>
        {fontSize === DEFAULT_FONT_SIZE ? null : (
          <Button variant="ghost" size="icon" onClick={() => setFontSize(DEFAULT_FONT_SIZE)} aria-label={t("reset")}>
            <ResetIcon size={20} />
          </Button>
        )}
        <Button variant="outline" size="icon" onClick={() => setFontSize(fontSize - STEP)} disabled={fontSize <= MIN_FONT_SIZE} aria-label={t("decrease")}>
          <MinusIcon size={20} />
        </Button>
        <span className="rp-callout min-w-[3.5rem] text-center text-rp-ink tabular-nums" aria-live="polite">
          {formatLocalizedNumber(fontSize, locale)}%
        </span>
        <Button variant="outline" size="icon" onClick={() => setFontSize(fontSize + STEP)} disabled={fontSize >= MAX_FONT_SIZE} aria-label={t("increase")}>
          <PlusIcon size={20} />
        </Button>
      </div>
    </div>
  );
}

/** Applies the stored font size on every page and whenever a control changes it. */
function FontSizeSync() {
  const [fontSize] = useFontSize();
  useEffect(() => {
    applyFontSize(fontSize);
  }, [fontSize]);
  return null;
}

/** Root-level: applies the stored font size on every page. */
export function AccessibilitySidebar() {
  return <FontSizeSync />;
}
