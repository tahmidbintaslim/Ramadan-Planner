"use client";

import type { ReactNode } from "react";
import { useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { BrandMark } from "@/components/icons/brand-mark";
import { cn } from "@/lib/utils";
import { LanguageSegmented, SettingsButton } from "./shell-actions";

/** The brand tile + name (v4): 40 teal tile, radius 12, the logo mark (white crescent, gold star); Headline name. */
export function BrandLockup({ className }: { className?: string }) {
  const t = useTranslations("common");
  return (
    <Link
      href="/"
      className={cn(
        "flex min-h-11 min-w-0 items-center gap-3 rounded-rp-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
        className,
      )}
    >
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-rp-input bg-rp-live text-rp-on-live">
        <BrandMark size={24} />
      </span>
      {/* The name stops growing where it would push the header buttons off a narrow phone. */}
      <span className="rp-headline text-[min(1.0625rem,6.4vw)]! whitespace-nowrap text-rp-ink">{t("appName")}</span>
    </Link>
  );
}

/**
 * The web homepage header (medium and regular, v4): brand lockup, the language segmented control (বাংলা | English)
 * and Text & Theme, in the 1200 content column with a hairline rule. `children` (page anchors) sit before the
 * language control and `actions` (sign in, start, the menu button) after Text & Theme; compact keeps the brand,
 * Text & Theme and the actions.
 */
export function SiteHeader({ className, children, actions }: { className?: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    // Sticks below the iPhone's clock; the ::before fills the strip behind the clock (0 high everywhere else).
    <header
      className={cn(
        "sticky top-[env(safe-area-inset-top)] z-40 border-b border-rp-rule bg-rp-page before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] before:bg-rp-page",
        className,
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1296px] items-center justify-between gap-2 px-4 medium:px-6 regular:px-12">
        <BrandLockup />
        <div className="flex items-center gap-2">
          {children}
          <LanguageSegmented className="hidden medium:inline-grid" />
          <SettingsButton />
          {actions}
        </div>
      </div>
    </header>
  );
}
