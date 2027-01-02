"use client";

import { ChevronLeft } from "lucide-react";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { RemindersContent } from "@/components/reminders/reminders-content";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useTranslations } from "@/i18n/use-intl";
import { SETTINGS_SECTION_TITLES, closeSettings, openSettings, popupScreen, useSettingsPopup } from "@/lib/settings-popup";
import { SettingsList } from "./settings-content";
import { SETTINGS_SCREENS } from "./settings-sections";
import { SettingsNav } from "./settings-ui";

/** Settings over the current page: a sheet from the bottom on phones, a box in the middle beside the sidebar. */
export function SettingsPopupSheet() {
  const t = useTranslations();
  const { open, screen } = useSettingsPopup();
  const title = screen === "list" ? "settings.title" : screen === "reminders" ? "nav.remindersShort" : SETTINGS_SECTION_TITLES[screen].join(".");
  const Screen = screen === "list" ? SettingsList : screen === "reminders" ? RemindersContent : SETTINGS_SCREENS[screen];
  return (
    <Sheet open={open} onOpenChange={(next) => !next && closeSettings()}>
      <SheetContent
        side="bottom"
        onBack={screen === "list" ? undefined : () => openSettings()}
        // One height for every screen, so the popup does not jump between them.
        className="h-[88dvh] gap-0 overflow-hidden rounded-t-rp-xl border-0 bg-rp-page regular:inset-x-0 regular:top-[6dvh] regular:bottom-auto regular:mx-auto regular:w-full regular:max-w-[560px] regular:max-h-[760px] regular:rounded-rp-xl"
      >
        <div className="flex min-h-16 shrink-0 items-center gap-1 px-4 pe-16">
          {screen === "list" ? null : (
            <button
              type="button"
              aria-label={t("settings.back")}
              onClick={() => openSettings()}
              className="-ms-3 inline-flex size-11 shrink-0 items-center justify-center rounded-rp-full text-rp-accent hover:bg-rp-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
            >
              <ChevronLeft size={24} strokeWidth={LUCIDE_STROKE} aria-hidden />
            </button>
          )}
          <SheetTitle className="rp-h2 min-w-0 text-rp-ink">{t(title)}</SheetTitle>
          <SheetDescription className="sr-only">{t("settings.popupDescription")}</SheetDescription>
        </div>
        {/* The popup's own title stands in for the page's. */}
        <div key={screen} className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [&_h1]:hidden">
          <SettingsNav
            value={(e, href) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              // Already there, behind the popup.
              if (href === window.location.pathname) {
                e.preventDefault();
                closeSettings();
                return;
              }
              const next = popupScreen(href);
              if (!next) return;
              e.preventDefault();
              openSettings(next);
            }}
          >
            <Screen />
          </SettingsNav>
        </div>
      </SheetContent>
    </Sheet>
  );
}
