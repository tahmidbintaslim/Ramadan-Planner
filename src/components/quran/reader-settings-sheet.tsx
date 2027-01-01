import type { ReactNode } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Chip } from "@/components/ui/chip";
import { Switch } from "@/components/ui/switch";
import { featureOn } from "@/config/features";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatLocalizedNumber } from "@/lib/locale-number";

/** Arabic text sizes in px (the line height is twice the size). public/offline-quran.html offers the same. */
export const ARABIC_SIZES = [24, 28, 34, 42] as const;
export const SPEEDS = [0.75, 1, 1.25, 1.5] as const;
/** Times each ayah is played before the next; Infinity stays on it. */
export const REPEATS = [1, 3, 5, Infinity] as const;
/** Minutes until the recitation pauses; 0 is off. */
export const SLEEP_MINUTES = [0, 15, 30, 60] as const;

export interface ReaderSettings {
  arabicSize: (typeof ARABIC_SIZES)[number];
  speed: (typeof SPEEDS)[number];
  repeat: (typeof REPEATS)[number];
  sleep: (typeof SLEEP_MINUTES)[number];
  transliteration: boolean;
  words: boolean;
  /** Both translations under each ayah, not only the UI language's. */
  both: boolean;
}

function Choice<T extends number>({ label, hint, options, value, onChange, text }: {
  label: string;
  hint?: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  text: (option: T) => ReactNode;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <p className="rp-row font-semibold text-rp-ink">{label}</p>
      {hint ? <p className="rp-small text-rp-muted">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Chip key={option} selected={option === value} onClick={() => onChange(option)}>
            {text(option)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4">
      <span>
        <span className="rp-row block font-semibold text-rp-ink">{label}</span>
        {hint ? <span className="rp-small block text-rp-muted">{hint}</span> : null}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function ReaderSettingsSheet({ open, onOpenChange, settings, onChange, reciterPicker }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: ReaderSettings;
  onChange: (patch: Partial<ReaderSettings>) => void;
  reciterPicker: ReactNode;
}) {
  const t = useTranslations("quranSettings");
  const tReader = useTranslations("quranReader");
  const locale = useLocale();
  const n = (value: number) => formatLocalizedNumber(value, locale);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-t-rp-xl border-0 bg-rp-page">
        <SheetHeader>
          <SheetTitle className="rp-h2 text-rp-ink">{t("title")}</SheetTitle>
          <SheetDescription className="sr-only">{t("description")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <Choice
            label={t("arabicSize")}
            options={ARABIC_SIZES}
            value={settings.arabicSize}
            onChange={(arabicSize) => onChange({ arabicSize })}
            text={(px) => t(`size.${px}`)}
          />
          <Toggle label={tReader("bothTranslations")} checked={settings.both} onChange={(both) => onChange({ both })} />
          {featureOn("wordByWord") ? (
            <>
              <Toggle label={t("transliteration")} hint={t("transliterationHint")} checked={settings.transliteration} onChange={(transliteration) => onChange({ transliteration })} />
              <Toggle label={t("words")} checked={settings.words} onChange={(words) => onChange({ words })} />
            </>
          ) : null}
          <div className="space-y-2">
            <p id="reciter-label" className="rp-row font-semibold text-rp-ink">{tReader("reciter")}</p>
            {reciterPicker}
          </div>
          <Choice
            label={t("speed")}
            options={SPEEDS}
            value={settings.speed}
            onChange={(speed) => onChange({ speed })}
            text={(speed) => `${n(speed)}×`}
          />
          <Choice
            label={t("repeat")}
            hint={t("repeatHint")}
            options={REPEATS}
            value={settings.repeat}
            onChange={(repeat) => onChange({ repeat })}
            text={(times) => (times === 1 ? t("off") : times === Infinity ? t("repeatOn") : t("times", { n: n(times) }))}
          />
          <Choice
            label={t("sleep")}
            hint={t("sleepHint")}
            options={SLEEP_MINUTES}
            value={settings.sleep}
            onChange={(sleep) => onChange({ sleep })}
            text={(minutes) => (minutes === 0 ? t("off") : t("minutes", { n: n(minutes) }))}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
