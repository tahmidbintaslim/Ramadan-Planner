"use client";

import type React from "react";
import { useTranslations } from "@/i18n/use-intl";
import { useDistrictLabel } from "@/components/layout/app-header";
import { Link } from "@/components/shared/link";
import { SUPPORT_CONFIG } from "@/config/support";

/** Underlined (colour alone does not say "link"), with a 44 px hit area around the 18 px line. */
const inline =
  "relative whitespace-nowrap text-rp-accent underline underline-offset-4 after:absolute after:inset-x-0 after:-inset-y-3.5 print:hidden";

/**
 * "Wrong time? Tell us" after the times' source line (#18): an email to the contact address, prefilled with the
 * place, the date and the source the user sees, so a report can be checked against the local mosque or IFB.
 */
export function ReportTimeLink({ source }: { source: string }) {
  const t = useTranslations("prayer");
  const tAdjust = useTranslations("fineTune");
  const place = useDistrictLabel() ?? "";
  const email = SUPPORT_CONFIG.contactEmail?.trim();
  if (!email) return null;
  // Filled in on tap: the date, page and place differ between the server render and the browser.
  const fill = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const date = new Date().toLocaleDateString("en-CA");
    const subject = t("reportSubject", { place, date });
    const body = `${t("reportBody")}\n\n${source}\n${location.href}`;
    e.currentTarget.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  return (
    <>
    <Link href="/settings/prayer-times" className={inline} data-testid="adjust-time">
      {tAdjust("title")}
    </Link>
    {" · "}
    <a href={`mailto:${email}`} onClick={fill} className={inline} data-testid="report-time">
      {t("reportTime")}
    </a>
    </>
  );
}
