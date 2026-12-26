import { useTranslations } from "@/i18n/use-intl";

/**
 * "AlAdhan · <method> · <Asr school>" in the UI language, for the method and school a response was calculated with;
 * "Our calculation · …" when the server calculated it because AlAdhan was unreachable (source "local"). The official
 * Islamic Foundation table is named first: alone for the timetable (source "ifb"), before the source of the other
 * prayers for a day (`official`). With the user's own minute corrections (`adjusted`) it ends by saying so.
 */
export function useCalcSource(): (
  calc: { method: number; school: number } | undefined,
  source?: string,
  official?: boolean,
  adjusted?: boolean,
) => string | null {
  const t = useTranslations("calc");
  return (calc, source, official, adjusted) => {
    const join = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ") || null;
    const own = adjusted && t("adjusted");
    if (source === "ifb") return join(t("sourceOfficial"), own);
    const line = calc
      ? t(source === "local" ? "sourceLineLocal" : "sourceLine", {
          method: t(`methods.m${calc.method}`),
          school: t(calc.school === 1 ? "hanafiAsr" : "standardAsr"),
        })
      : null;
    return join(official && t("sourceOfficialDay"), line, own);
  };
}

/** The method name alone. */
export function useMethodName(): (method: number) => string {
  const t = useTranslations("calc");
  return (method) => t(`methods.m${method}`);
}
