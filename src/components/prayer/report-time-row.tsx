import type React from "react";
import { ChevronRight, Mail } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { ROW } from "@/components/settings/row";
import { SUPPORT_CONFIG } from "@/config/support";

/**
 * Settings › Location & prayer times: "Wrong time? Tell us" (#18), an email to the contact address, prefilled with the
 * place, the date and the source of the times last shown, so a report can be checked against the local mosque or IFB.
 */
export function ReportTimeRow({ place, source }: { place: string; source: () => string }) {
  const t = useTranslations("prayer");
  const email = SUPPORT_CONFIG.contactEmail?.trim();
  if (!email) return null;
  // Filled in on tap: the date, page and place differ between the server render and the browser.
  const fill = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const subject = t("reportSubject", { place, date: new Date().toLocaleDateString("en-CA") });
    const body = `${t("reportBody")}\n\n${source()}\n${location.href}`;
    e.currentTarget.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  return (
    <a href={`mailto:${email}`} onClick={fill} className={ROW} data-testid="report-time">
      <Mail size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
      <span className="min-w-0 flex-1">{t("reportTime")}</span>
      <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
    </a>
  );
}
