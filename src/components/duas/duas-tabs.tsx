import { useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/duas", labelKey: "duasShort" },
  { href: "/tasbih", labelKey: "tasbihShort" },
] as const;

/** The top of the duas and tasbih page: one title and a tab each. The tabs are links, so both keep their old address. */
export function DuasTabs({ current, intro }: { current: (typeof TABS)[number]["href"]; intro: string }) {
  const t = useTranslations("nav");
  return (
    <>
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{t("duas")}</h1>
        <p className="rp-small text-rp-muted">{intro}</p>
      </div>
      <nav aria-label={t("duas")} className="grid min-h-[50px] grid-cols-2 rounded-rp-input border border-rp-input bg-rp-accent-tint p-0.5">
        {TABS.map(({ href, labelKey }) => (
          <Link
            key={href}
            href={href}
            aria-current={href === current ? "page" : undefined}
            className={cn(
              "rp-callout flex min-h-11 items-center justify-center rounded-rp-sm px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus",
              href === current ? "bg-rp-surface font-semibold text-rp-ink shadow-rp-soft ring-1 ring-rp-accent" : "text-rp-muted hover:text-rp-ink",
            )}
          >
            {t(labelKey)}
          </Link>
        ))}
      </nav>
    </>
  );
}
