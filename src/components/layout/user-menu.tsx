import { UserButton, useClerk } from "@clerk/tanstack-react-start";
import { LogOut } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";
import { clearPersonalDeviceData } from "@/lib/sign-out-cleanup";

/** Clerk's avatar menu. Its own "Sign out" would leave personal data on the device, so ours replaces it. */
export function UserMenu() {
  const t = useTranslations("auth");
  const { signOut } = useClerk();
  return (
    <UserButton appearance={{
        elements: {
          userButtonPopoverActionButton__signOut: { display: "none" },
          // The 28 px picture in a 44 px target.
          userButtonTrigger: { width: "2.75rem", height: "2.75rem", justifyContent: "center" },
        },
      }}>
      <UserButton.MenuItems>
        <UserButton.Action
          label={t("logout")}
          labelIcon={<LogOut size={16} aria-hidden />}
          onClick={async () => {
            await clearPersonalDeviceData();
            await signOut({ redirectUrl: "/" });
          }}
        />
      </UserButton.MenuItems>
    </UserButton>
  );
}
