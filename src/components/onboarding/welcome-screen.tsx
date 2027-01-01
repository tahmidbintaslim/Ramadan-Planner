import { track } from "@/lib/track";
import { useRouter } from "@tanstack/react-router";
import { useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { TextThemeButton } from "@/components/shared/accessibility-sidebar";
import { LanguageSegmented } from "@/components/layout/shell-actions";
import { usePlaceSaved } from "@/hooks/use-place-saved";
import { defaultLocation, markOnboardingDone, writeStoredLocation, type StoredLocation } from "@/lib/user-location";
import { LocationPickerFields, useLocationPicker } from "./location-picker";
import { OfflineQuranSwitch, useOfflineQuranChoice } from "./offline-quran";

/**
 * First-run onboarding on one screen, no sign-up: the place, from the device's position or a search. The times and,
 * unless the visitor picks one here, the language follow from it. "Not now" uses Dhaka. The choice is stored on this
 * device only (see `@/lib/user-location`). The one other question: keep the Quran here to read offline.
 */
export function WelcomeScreen() {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const placeSaved = usePlaceSaved();
  const quran = useOfflineQuranChoice();

  async function finish(loc: StoredLocation) {
    track("location_set");
    writeStoredLocation(loc);
    markOnboardingDone();
    quran.save();
    // Replace the entry: back from Today must not land inside a finished onboarding.
    await router.navigate({ to: "/today", replace: true });
    // A second or borrowed device must not move the account's reminders to another city.
    placeSaved(loc, { onlyIfUnset: true });
  }
  const picker = useLocationPicker({ onSubmit: finish });

  function confirm() {
    const loc = picker.resolve();
    if (loc) void finish(loc);
  }

  return (
    <div className="min-h-[calc(100dvh-env(safe-area-inset-top))] bg-rp-page">
      <main id="main-content" className="mx-auto flex min-h-[calc(100dvh-env(safe-area-inset-top))] w-full max-w-[560px] flex-col px-4 medium:px-6">
        <div className="flex min-h-14 items-center justify-between pt-2">
          <LanguageSegmented />
          <TextThemeButton className="-mr-2" />
        </div>
        {/* Short on purpose: the offline question is above the buttons on a 360 x 640 phone. */}
        <div className="flex flex-col gap-1 pt-4 pb-5">
          <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>
          <p className="rp-body text-rp-muted">{t("subtitle")}</p>
        </div>
        <LocationPickerFields picker={picker} />
        <p className="rp-caption pt-2 pb-5 text-rp-muted">{t("privacyNote")}</p>
        <OfflineQuranSwitch checked={quran.wanted} onChange={quran.setWanted} />
        <div className="sticky bottom-0 mt-auto flex flex-col gap-1 bg-rp-page pt-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          <Button size="lg" className="w-full" onClick={confirm}>
            {t("start")}
          </Button>
          <Button variant="quiet" className="h-auto min-h-11 w-full whitespace-normal py-2" onClick={() => void finish(defaultLocation())}>
            {t("later")}
          </Button>
        </div>
      </main>
    </div>
  );
}
