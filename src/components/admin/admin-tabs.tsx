import { useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin", labelKey: "overview" },
  { href: "/admin/announcements", labelKey: "announcements" },
  { href: "/admin/daily-content", labelKey: "dailyContent" },
] as const;

export function AdminTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  const t = useTranslations("contentReview.tabs");
  return (
    <nav aria-label={t("label")} className="mx-auto mb-4 flex w-full max-w-5xl gap-1 rounded-rp-input bg-rp-accent-tint p-0.5">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={cn(
            "rp-small flex min-h-11 flex-auto items-center justify-center rounded-[7px] px-1 text-center font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
            tab.href === current ? "bg-rp-surface text-rp-ink shadow-sm" : "text-rp-muted hover:text-rp-ink",
          )}
        >
          {t(tab.labelKey)}
        </Link>
      ))}
    </nav>
  );
}
