import { track } from "@/lib/track";
import { useRouter } from "@tanstack/react-router";
import { useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/icons/brand-mark";
import { TextThemeButton } from "@/components/shared/accessibility-sidebar";
import { LanguageSegmented } from "@/components/layout/shell-actions";
import { usePlaceSaved } from "@/hooks/use-place-saved";
import { defaultLocation, markOnboardingDone, writeStoredLocation, type StoredLocation } from "@/lib/user-location";
import { LocationPickerFields, useLocationPicker } from "./location-picker";
import { WELCOME_CARD_KEY } from "./welcome-card";

/**
 * First-run onboarding on one screen, no sign-up: the place, from the device's position or a search. The times and,
 * unless the visitor picks one here, the language follow from it. "Not now" uses Dhaka. The choice is stored on this
 * device only (see `@/lib/user-location`); Today then shows a one-time welcome card.
 */
export function WelcomeScreen() {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const placeSaved = usePlaceSaved();

  async function finish(loc: StoredLocation) {
    track("location_set");
    writeStoredLocation(loc);
    markOnboardingDone();
    try {
      localStorage.setItem(WELCOME_CARD_KEY, "1");
    } catch {
      // No storage: Today simply shows no welcome card.
    }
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
        <div className="flex flex-col items-center gap-2 pt-6 pb-6 text-center">
          <span aria-hidden="true" className="rp-pop mb-2 flex size-16 items-center justify-center rounded-[20px] bg-rp-live text-rp-on-live">
            <BrandMark size={40} />
          </span>
          <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>
          <p className="rp-body text-rp-muted">{t("subtitle")}</p>
        </div>
        <LocationPickerFields picker={picker} />
        <p className="rp-caption pt-4 text-center text-rp-muted">{t("privacyNote")}</p>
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
