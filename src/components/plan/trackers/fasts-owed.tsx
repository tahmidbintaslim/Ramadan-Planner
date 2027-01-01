import { useId } from "react";
import { Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { PAUSE_EVENT, PAUSE_KEY, parsePause, writePause } from "@/lib/pause";

/** The fasts to make up, counted by the person (in the salah tracker and "My Ramadan"). */
export function FastsOwed() {
  const t = useTranslations("pause");
  const locale = useLocale();
  const id = useId();
  const pause = parsePause(useStoredRaw(PAUSE_KEY, PAUSE_EVENT));
  return (
    <div className="space-y-1">
      <div role="group" aria-labelledby={id} className="flex flex-wrap items-center justify-between gap-2">
        <span id={id} className="rp-row text-rp-ink">{t("fasts")}</span>
        <span className="flex items-center gap-2">
          <Button
            type="button"
            variant="soft"
            size="icon"
            aria-label={t("less")}
            disabled={pause.fasts === 0}
            onClick={() => writePause({ ...pause, fasts: pause.fasts - 1 })}
          >
            <Minus aria-hidden="true" />
          </Button>
          <span aria-live="polite" className="rp-row min-w-8 text-center tabular-nums text-rp-ink">
            {formatLocalizedNumber(pause.fasts, locale)}
          </span>
          <Button
            type="button"
            variant="soft"
            size="icon"
            aria-label={t("more")}
            onClick={() => writePause({ ...pause, fasts: pause.fasts + 1 })}
          >
            <Plus aria-hidden="true" />
          </Button>
        </span>
      </div>
      <p className="rp-measure rp-caption text-rp-muted">{t("note")}</p>
    </div>
  );
}
