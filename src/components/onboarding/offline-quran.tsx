import { useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { QURAN_SIZE_MB, SURAH_COUNT, downloadQuran, setQuranWanted, useQuranDownload } from "@/lib/quran-offline";
import { QURAN_OFFLINE_KEY } from "@/lib/sign-out-cleanup";

const subscribeNever = () => () => {};
const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
const notAsked = () => {
  try {
    return typeof caches !== "undefined" && localStorage.getItem(QURAN_OFFLINE_KEY) === null;
  } catch {
    return false;
  }
};

function useBody() {
  const t = useTranslations("onboarding");
  return t("quranBody", { size: formatLocalizedNumber(QURAN_SIZE_MB.download, useLocale()) });
}

/** The question in first-run onboarding: on unless the browser saves data. The download starts on Today (AppShell). */
export function useOfflineQuranChoice() {
  const dataSaver = useSyncExternalStore(subscribeNever, saveData, () => false);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const wanted = chosen ?? !dataSaver;
  return { wanted, setWanted: setChosen, save: () => setQuranWanted(wanted) };
}

export function OfflineQuranSwitch({ checked, onChange }: { checked: boolean; onChange: (on: boolean) => void }) {
  const t = useTranslations("onboarding");
  return (
    <div className="flex items-center gap-4 rounded-rp-md bg-rp-surface px-4 py-3">
      <div className="min-w-0 flex-1">
        <p id="offline-quran" className="rp-row text-rp-ink">{t("quranTitle")}</p>
        <p id="offline-quran-body" className="rp-small rp-measure text-rp-muted">{useBody()}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-labelledby="offline-quran" aria-describedby="offline-quran-body" />
    </div>
  );
}

/** Today, once, for someone who signed in on a device that skipped onboarding. */
export function OfflineQuranCard() {
  const t = useTranslations("onboarding");
  const { isGuest, loading } = useAuth();
  const ask = useSyncExternalStore(subscribeNever, notAsked, () => false);
  const [answered, setAnswered] = useState(false);
  const body = useBody();
  const { saved } = useQuranDownload();
  // Nothing to ask someone who has it already.
  if (loading || isGuest || !ask || answered || saved === null || saved >= SURAH_COUNT) return null;
  const answer = (yes: boolean) => {
    setAnswered(true);
    if (yes) void downloadQuran();
    else setQuranWanted(false);
  };
  return (
    <section aria-labelledby="offline-quran" data-testid="offline-quran-card" className="mb-8 flex flex-col gap-4 rounded-rp-md bg-rp-surface p-4">
      <div>
        <h2 id="offline-quran" className="rp-row font-semibold text-rp-ink">{t("quranTitle")}</h2>
        <p className="rp-small rp-measure text-rp-muted">{body}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button variant="soft" onClick={() => answer(true)}>{t("quranYes")}</Button>
        <Button variant="quiet" onClick={() => answer(false)}>{t("quranNo")}</Button>
      </div>
    </section>
  );
}
