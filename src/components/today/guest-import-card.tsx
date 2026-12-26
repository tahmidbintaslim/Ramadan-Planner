import { useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { useRamadanSeason } from "@/hooks/use-shell-day";
import { useTranslations } from "@/i18n/use-intl";
import { hasGuestRecords, importGuestRecords } from "@/lib/guest-import";
import { previousRamadan } from "@/lib/ramadan-month";

/** "Not now". Personal like the records themselves: signing out clears both. */
const DISMISSED_KEY = "rp_guest_import_dismissed";
/** Carries "not everything was added" over the reload. */
const FAILED_KEY = "rp_guest_import_failed";
const subscribeNoop = () => () => {};
const wasDismissed = () => {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return true;
  }
};

function store(area: "localStorage" | "sessionStorage", key: string) {
  try {
    window[area].setItem(key, "1");
  } catch {
    // Storage blocked: asked again next time.
  }
}
const hadFailed = () => {
  try {
    return sessionStorage.getItem(FAILED_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * After sign-in, when this device still holds a guest's records: asks before adding them, because the phone may have
 * been someone else's until now and a journal is private.
 */
export function GuestImportCard() {
  const { isGuest, loading } = useAuth();
  const season = useRamadanSeason();
  const months = useMemo(() => season && [season.month, previousRamadan(season.month)], [season]);
  if (loading || isGuest || !months) return null;
  return <Card months={months} />;
}

function Card({ months }: { months: Parameters<typeof importGuestRecords>[0] }) {
  const t = useTranslations("guestImport");
  const todayISO = useLocalTodayISO();
  const offer = useSyncExternalStore(subscribeNoop, () => !wasDismissed() && hasGuestRecords(months, todayISO), () => false);
  const failedBefore = useSyncExternalStore(subscribeNoop, hadFailed, () => false);
  const [state, setState] = useState<"idle" | "busy" | "failed" | "closed">("idle");
  if (state === "closed" || (state !== "busy" && !offer)) return null;
  const busy = state === "busy";
  const failed = !busy && (state === "failed" || failedBefore);
  return (
    <section aria-labelledby="guest-import-title" data-testid="guest-import" className="mb-4 flex flex-col gap-3 rounded-rp-md bg-rp-accent-tint p-4">
      <h2 id="guest-import-title" className="rp-row font-semibold text-rp-ink">
        {t("title")}
      </h2>
      <p className="rp-small rp-measure text-rp-ink">{t("body")}</p>
      <p role="status" className={failed ? "rp-small rp-measure font-semibold text-rp-ink" : "sr-only"}>
        {busy ? t("adding") : failed ? t("failed") : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          aria-disabled={busy}
          onClick={async () => {
            if (busy) return;
            setState("busy");
            const all = await importGuestRecords(months, todayISO).catch(() => false);
            store(all ? "localStorage" : "sessionStorage", all ? DISMISSED_KEY : FAILED_KEY);
            // The screens hold the account as it was before: saving from them would undo what was just added.
            if (all || navigator.onLine) window.location.reload();
            else setState("failed");
          }}
        >
          {busy ? t("adding") : t("add")}
        </Button>
        {busy ? null : (
          <Button
            type="button"
            variant="quiet"
            onClick={() => {
              store("localStorage", DISMISSED_KEY);
              setState("closed");
            }}
          >
            {t("later")}
          </Button>
        )}
      </div>
    </section>
  );
}
