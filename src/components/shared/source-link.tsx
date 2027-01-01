import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";

/** A reference line that opens the original page, 44 px to tap without making the line taller. Plain text without a page. */
export function SourceLink({ href, children }: { href?: string | null; children: ReactNode }) {
  const t = useTranslations("supportPage");
  if (!href) return <>{children}</>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="-my-3 inline-flex min-h-11 items-center gap-1.5 rounded-rp-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
    >
      {children}
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
      <span className="sr-only">({t("opensNewTab")})</span>
    </a>
  );
}
