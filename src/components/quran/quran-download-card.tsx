import { useEffect, useState } from "react";
import { CloudDownload, CloudCheck } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { formatLocalizedNumber } from "@/lib/locale-number";
import {
  QURAN_SIZE_MB,
  SURAH_COUNT,
  cancelQuranDownload,
  deleteSavedQuran,
  downloadQuran,
  useQuranDownload,
} from "@/lib/quran-offline";

/** Keep the whole Quran on this device: the size first, then progress, cancel, continue and remove. */
export function QuranDownloadCard() {
  const t = useTranslations("quranOffline");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const n = (value: number) => formatLocalizedNumber(value, locale);
  const { available, saved: known, running, failed } = useQuranDownload();
  const saved = known ?? 0;
  const [confirming, setConfirming] = useState(false);

  // Back online after a break: go on by itself.
  useEffect(() => {
    if (!failed) return;
    const resume = () => void downloadQuran();
    window.addEventListener("online", resume);
    return () => window.removeEventListener("online", resume);
  }, [failed]);

  if (!available) return null;
  const complete = saved >= SURAH_COUNT;
  const Icon = complete ? CloudCheck : CloudDownload;

  return (
    <section
      aria-labelledby="quran-download-title"
      data-testid="quran-download"
      className="flex flex-col gap-3 rounded-rp-lg bg-rp-surface p-4 shadow-rp-soft"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rp-accent-tint text-rp-accent">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="quran-download-title" className="rp-row font-semibold text-rp-ink">
            {complete ? t("savedTitle") : t("title")}
          </h2>
          <p className="rp-small text-rp-muted">
            {complete ? t("savedBody") : t("body", { device: n(QURAN_SIZE_MB.device), download: n(QURAN_SIZE_MB.download) })}
          </p>
        </div>
      </div>

      {running || (saved > 0 && !complete) ? (
        <div className="space-y-1">
          {running ? <Progress value={(saved / SURAH_COUNT) * 100} aria-label={t("title")} /> : null}
          <p className="rp-small tabular-nums text-rp-ink">{t("progress", { done: n(saved), total: n(SURAH_COUNT) })}</p>
        </div>
      ) : null}
      {/* Announced once per change, not once per surah. */}
      <p role="status" className="rp-small text-rp-ink empty:absolute">
        {failed ? t("stopped") : ""}
      </p>

      <div className="flex flex-wrap gap-2">
        {running ? (
          <Button variant="outline" onClick={cancelQuranDownload}>
            {tCommon("cancel")}
          </Button>
        ) : complete ? null : (
          <Button disabled={known === null} onClick={() => void downloadQuran()}>{saved > 0 ? t("downloadRest") : t("download")}</Button>
        )}
        {saved > 0 && !running ? (
          <Dialog open={confirming} onOpenChange={setConfirming}>
            <DialogTrigger asChild>
              <Button variant="quiet">{t("remove")}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("removeTitle")}</DialogTitle>
                <DialogDescription>{t("removeBody")}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{tCommon("cancel")}</Button>
                </DialogClose>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setConfirming(false);
                    void deleteSavedQuran();
                  }}
                >
                  {tCommon("delete")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : null}
      </div>
    </section>
  );
}
