"use client";

import { useEffect, useState, useTransition } from "react";
import { useClerk } from "@clerk/tanstack-react-start";
import { ChevronRight, KeyRound, LogIn, LogOut, UserPlus } from "lucide-react";
import { getUserProfileAction, updateUserProfileAction } from "@/actions/planner";
import { LUCIDE_STROKE } from "@/components/layout/nav-items";
import { useAuth } from "@/components/providers/auth-provider";
import { FocusSafeButton } from "@/components/ui/focus-safe-button";
import { Button } from "@/components/ui/button";
import { Input, fieldClass } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useTranslations } from "@/i18n/use-intl";
import { clearPersonalDeviceData } from "@/lib/sign-out-cleanup";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { GuestImportCard } from "@/components/today/guest-import-card";
import { AccountDataRows } from "./account-data-rows";
import { DIVIDER, ROW } from "./location-prayer-card";
import { NewsletterRow } from "./newsletter";
import { GROUP, SettingsRow, StatusNote } from "./settings-ui";

/** Settings › Account: the profile, sign-out, data export and deletion; a guest gets the two ways in. */
export function AccountScreen() {
  const t = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const { signOut, openUserProfile } = useClerk();
  const { user, isGuest, loading } = useAuth();
  const [isPending, startTransition] = useTransition();

  const [displayName, setDisplayName] = useState("");
  // Save stays off until the real profile has loaded: the name above is empty until then (#8).
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || isGuest) return;
    startTransition(async () => {
      const res = await getUserProfileAction();
      if (!res.ok) {
        setError(t("genericError"));
        return;
      }
      setProfileLoaded(true);
      setDisplayName(res.data.displayName);
    });
  }, [isGuest, loading, t]);

  const handleLogout = () => {
    startTransition(async () => {
      await clearPersonalDeviceData();
      await signOut({ redirectUrl: "/" });
    });
  };

  const saveProfile = () => {
    if (isGuest) return;

    setError(null);
    setStatus(null);

    startTransition(async () => {
      // The name alone: the place is set in Location & prayer times and must not be sent back from here.
      const res = await updateUserProfileAction({ displayName: displayName.trim() });
      if (!res.ok) {
        setError(t("genericError"));
        return;
      }

      setStatus(t("saved"));
    });
  };

  if (loading) return <Skeleton className="h-28 rounded-rp-md" />;
  if (isGuest) {
    return (
      <div className="space-y-2">
        <ul className={GROUP}>
          <SettingsRow href="/sign-in" icon={LogIn} label={t("signInToSync")} />
          <SettingsRow href="/sign-up" icon={UserPlus} label={tAuth("signup")} onClick={() => track("signup_cta", "/settings")} />
        </ul>
        <p className="rp-small rp-measure px-4 text-rp-muted">{t("guestNote")}</p>
      </div>
    );
  }

  return (
    <>
      <StatusNote error={error} status={status} />
      <ul className={GROUP}>
        <li className={cn(DIVIDER, ROW, "hover:bg-transparent")}>
          <span className="min-w-0 flex-1 truncate text-rp-muted">{user?.email}</span>
        </li>
        <li className={DIVIDER}>
          <button type="button" onClick={() => openUserProfile()} className={ROW}>
            <KeyRound size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-icon" />
            <span className="min-w-0 flex-1">{t("signInAndSecurity")}</span>
            <ChevronRight size={20} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0 text-rp-muted" />
          </button>
        </li>
        <li className={DIVIDER}>
          <FocusSafeButton type="button" onClick={handleLogout} disabled={isPending} className={cn(ROW, "text-destructive")}>
            <LogOut size={24} strokeWidth={LUCIDE_STROKE} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1">{tAuth("logout")}</span>
          </FocusSafeButton>
        </li>
      </ul>

      <section aria-labelledby="settings-profile" className="space-y-2">
        <h2 id="settings-profile" className="rp-caption px-4 text-rp-muted">
          {t("profileSettings")}
        </h2>
        <div className="space-y-4 rounded-rp-md bg-rp-surface p-4">
          <div className="space-y-1.5">
            <Label htmlFor="display-name" className="rp-small text-rp-ink">
              {t("displayName")}
            </Label>
            <Input id="display-name" autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className={fieldClass} />
          </div>
          <Button onClick={saveProfile} disabled={isPending || !profileLoaded}>
            {tCommon("save")}
          </Button>
        </div>
      </section>

      <NewsletterRow />
      <GuestImportCard inSettings />
      <AccountDataRows />
    </>
  );
}
