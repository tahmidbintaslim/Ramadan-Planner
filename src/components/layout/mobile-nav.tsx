"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "@/components/shared/link";
import { usePathname } from "@/hooks/use-pathname";
import { useTranslations } from "@/i18n/use-intl";
import { Show } from "@clerk/tanstack-react-start";
import { CrescentIcon } from "@/components/icons/islamic-icons";
import { useIsAdmin } from "@/hooks/use-is-admin";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { settingsLinkClick } from "@/lib/settings-popup";
import { cn } from "@/lib/utils";
import { LUCIDE_STROKE, MORE_ICON, PRIMARY_NAV, SECONDARY_NAV, isNavActive, type NavItem } from "./nav-items";
import { GuestAuthButtons, LanguageSegmented } from "./shell-actions";

// Tab bar (compact and medium, below 835px; v4): full width on bg/bar with a hairline rule, 56 tall plus the safe
// area, five labelled items as wide as their labels need (icon 24 + Footnote 13, 44 minimum). The selected item reads text/selected. The
// fifth item opens the "More" sheet: every other destination as one list, and for guests the language (Text &
// Theme is in the header and in Settings). AppShell pads <main> by BOTTOM_NAV_CLEARANCE so content never hides behind it.

const itemClass =
  "rp-pressable flex h-14 w-full min-w-11 flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus";

function TabContent({ icon: Icon, label, active }: { icon: NavItem["icon"]; label: string; active: boolean }) {
  return (
    <>
      {/* The tint says which page is open without relying on the text colour alone. */}
      <span className="relative flex h-7 w-14 items-center justify-center">
        {active ? <span aria-hidden="true" className="rp-nav-pill absolute inset-0 rounded-rp-full bg-rp-accent-tint" /> : null}
        <Icon size={24} strokeWidth={LUCIDE_STROKE} className="relative" />
      </span>
      {/* Five labels share the bar, so they stop growing where they would touch. */}
      <span className="rp-caption text-[min(0.8125rem,4.2vw)]! leading-none whitespace-nowrap">{label}</span>
    </>
  );
}

function MoreSheetBody({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const pathname = usePathname();
  const isAdmin = useIsAdmin();

  return (
    <div className="flex flex-col gap-6 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <nav aria-label={t("more")}>
        <ul className="overflow-hidden rounded-rp-md bg-rp-surface">
              {SECONDARY_NAV.filter((i) => !i.adminOnly || isAdmin).map((item) => {
                const active = isNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href} className="relative after:absolute after:right-0 after:bottom-0 after:left-14 after:h-px after:bg-rp-rule last:after:hidden">
                    <Link
                      href={item.href}
                      onClick={(e) => {
                        onNavigate();
                        settingsLinkClick(e);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "rp-row flex min-h-[52px] items-center gap-4 px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus",
                        active ? "bg-rp-accent-tint font-semibold text-rp-selected" : "text-rp-ink hover:bg-rp-accent-tint/60",
                      )}
                    >
                      <Icon size={24} strokeWidth={LUCIDE_STROKE} className="shrink-0 text-rp-icon" />
                      <span className="min-w-0 flex-1">{t(item.labelKey)}</span>
                      <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
                    </Link>
                  </li>
                );
              })}
        </ul>
      </nav>
      {/* Guests may have landed in the wrong language; signed in, it is the first row of Settings. */}
      <Show when="signed-out">
      <section aria-labelledby="more-language" className="flex flex-col gap-2">
        <h3 id="more-language" className="rp-caption px-4 text-rp-muted">
          {tCommon("language")}
        </h3>
        <LanguageSegmented className="w-full" />
      </section>
      </Show>
      <div className="flex flex-col gap-2">
        <Show when="signed-out">
          <Link
            href="/"
            onClick={onNavigate}
            className="rp-row flex min-h-11 items-center gap-3 rounded-rp-input px-4 text-rp-accent hover:bg-rp-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
          >
            <CrescentIcon size={24} aria-hidden />
            {tCommon("exploreTheApp")}
          </Link>
        </Show>
        <GuestAuthButtons stacked />
      </div>
    </div>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = SECONDARY_NAV.some((i) => isNavActive(pathname, i.href));

  return (
    <nav
      aria-label={t("mainNav")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rp-rule bg-rp-bar pb-[env(safe-area-inset-bottom)] regular:hidden"
    >
      <ul className="mx-auto grid max-w-[834px] grid-cols-[repeat(5,auto)] px-2">
        {PRIMARY_NAV.map((item) => {
          const active = isNavActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(itemClass, active ? "text-rp-selected" : "text-rp-muted hover:text-rp-ink")}
              >
                <TabContent icon={item.icon} label={t(item.shortKey ?? item.labelKey)} active={active} />
              </Link>
            </li>
          );
        })}
        <li>
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                data-opens-sheet
                className={cn(itemClass, moreActive || moreOpen ? "text-rp-selected" : "text-rp-muted hover:text-rp-ink")}
              >
                <TabContent icon={MORE_ICON} label={t("more")} active={moreActive} />
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-rp-xl border-0 bg-rp-page">
              <SheetHeader className="px-4 pt-5 pb-0">
                <SheetTitle className="rp-h2 text-rp-ink">{t("more")}</SheetTitle>
                <SheetDescription className="sr-only">{t("moreDescription")}</SheetDescription>
              </SheetHeader>
              <MoreSheetBody onNavigate={() => setMoreOpen(false)} />
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}
