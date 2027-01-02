import { useUser } from "@clerk/tanstack-react-start";
import { User } from "lucide-react";
import { Link } from "@/components/shared/link";
import { useTranslations } from "@/i18n/use-intl";
import { settingsLinkClick } from "@/lib/settings-popup";
import { LUCIDE_STROKE } from "./nav-items";
import { roundButtonClass } from "./shell-actions";

/** The account picture: one tap to Settings › Account (sign-out included), not a second menu with the same rows. */
export function UserMenu() {
  const t = useTranslations("settings");
  const { user } = useUser();
  return (
    <Link href="/settings/account" onClick={settingsLinkClick} aria-label={t("account")} className={roundButtonClass}>
      {user?.imageUrl ? (
        <img src={user.imageUrl} alt="" width={28} height={28} className="size-7 rounded-rp-full" />
      ) : (
        <User size={24} strokeWidth={LUCIDE_STROKE} aria-hidden />
      )}
    </Link>
  );
}
