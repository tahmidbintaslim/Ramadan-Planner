import { useLocale, useTranslations } from "@/i18n/use-intl";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { qiblaDirection } from "@/lib/qibla";

/** "West, slightly north" and "278°" in the UI language. */
export function useQiblaLabel(): (bearing: number) => { direction: string; degrees: string } {
  const t = useTranslations("qibla");
  const locale = useLocale();
  return (bearing) => {
    const { main, toward } = qiblaDirection(bearing);
    return {
      direction: toward ? t("slightly", { main: t(`points.${main}`), toward: t(`toward.${toward}`) }) : t(`points.${main}`),
      degrees: `${formatLocalizedNumber(Math.round(bearing) % 360, locale)}°`,
    };
  };
}
