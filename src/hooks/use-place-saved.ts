import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { saveAccountPlace } from "@/lib/account-place";
import type { StoredLocation } from "@/lib/user-location";

/**
 * Call after the visitor saves a place. Someone signed in gets it in the account too (reminders use that one), and
 * someone who has not picked a language gets that place's (getUserLocale on the server).
 */
export function usePlaceSaved() {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("onboarding");
  const { user } = useAuth();
  return (loc: StoredLocation, options?: { onlyIfUnset?: boolean }) => {
    if (loc.kind === "default") return;
    if (user) void saveAccountPlace(loc, locale, options).then((ok) => ok || toast.error(t("accountPlaceFailed")));
    // Offline the messages cannot be reloaded; the next page load has the language.
    if ((loc.country === "BD") !== (locale === "bn") && navigator.onLine) void router.invalidate();
  };
}

/** Personal, so signing out clears it (src/lib/sign-out-cleanup.ts). */
const CHECKED_KEY = "rp_account_place_checked";

/** Once per sign-in: a place set as a guest fills an account that has none; a place the account has stays. */
export function useFillAccountPlace() {
  const { user } = useAuth();
  const locale = useLocale();
  const stored = useStoredLocation();
  const userId = user?.id;
  useEffect(() => {
    if (!userId || !stored || stored.kind === "default") return;
    try {
      if (localStorage.getItem(CHECKED_KEY) === userId) return;
    } catch {
      return; // Storage blocked: no stored place either.
    }
    void saveAccountPlace(stored, locale, { onlyIfUnset: true }).then((ok) => {
      if (ok) localStorage.setItem(CHECKED_KEY, userId);
    });
  }, [userId, stored, locale]);
}
