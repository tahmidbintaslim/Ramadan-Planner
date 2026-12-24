import { useSyncExternalStore } from "react";
import { useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { getConsentState, setConsent, subscribeConsent, type ConsentState } from "@/lib/consent";

/** The server and the hydrating render show nothing; the device's choice is read after mount. */
const useConsent = (): ConsentState => useSyncExternalStore(subscribeConsent, getConsentState, () => "off");

/** Asks once, on the public pages (the only ones Clarity records). Both answers look the same on purpose. */
export function CookieBanner() {
  const t = useTranslations("cookies");
  if (useConsent() !== "unset") return null;
  return (
    // Sticky, last in the page: always in view, and it takes its own space so it never hides the footer.
    <section
      aria-labelledby="cookie-banner-title"
      className="sticky bottom-0 z-30 border-t border-rp-rule bg-rp-surface pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-[1296px] flex-col gap-3 px-4 py-4 medium:px-6 regular:flex-row regular:items-center regular:justify-between regular:gap-8 regular:px-12">
        <div className="flex flex-col gap-1">
          <h2 id="cookie-banner-title" className="rp-headline text-rp-ink">{t("title")}</h2>
          <p className="rp-small text-rp-muted">
            {t("body")}{" "}
            <Link href="/privacy#recordings" className="text-rp-accent underline underline-offset-4">
              {t("more")}
            </Link>
          </p>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-3">
          <Button variant="soft" onClick={() => setConsent("denied")}>{t("decline")}</Button>
          <Button variant="soft" onClick={() => setConsent("granted")}>{t("accept")}</Button>
        </div>
      </div>
    </section>
  );
}

/** The current choice on /privacy, with the button that changes it. */
export function CookieChoice() {
  const t = useTranslations("cookies");
  const state = useConsent();
  if (state === "off") return null;
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="status" className="rp-body text-rp-ink">{t(`state.${state}`)}</p>
      {state === "granted" ? (
        <Button variant="soft" onClick={() => setConsent("denied")}>{t("turnOff")}</Button>
      ) : state === "denied" ? (
        <Button variant="soft" onClick={() => setConsent("granted")}>{t("turnOn")}</Button>
      ) : null}
    </div>
  );
}
