import { useState } from "react";
import { useUser } from "@clerk/tanstack-react-start";
import { setNewsletterAction } from "@/actions/account";
import { Switch } from "@/components/ui/switch";
import { useTranslations } from "@/i18n/use-intl";
import { accountRequired } from "@/lib/account-wall";
import { newsletterChoice } from "@/lib/newsletter";
import { cn } from "@/lib/utils";
import { ROW } from "./location-prayer-card";
import { GROUP } from "./settings-ui";

function useNewsletter() {
  const { user } = useUser();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const save = async (optedIn: boolean) => {
    if (state === "busy") return;
    setState("busy");
    const res = await setNewsletterAction(optedIn);
    if (res.ok) await user?.reload().catch(() => {});
    setState(res.ok ? "idle" : "failed");
  };
  return { ready: accountRequired() && !!user, choice: newsletterChoice(user?.publicMetadata), state, save };
}

/** Settings › Account: the same choice, changeable at any time. */
export function NewsletterRow() {
  const t = useTranslations("newsletter");
  const { ready, choice, state, save } = useNewsletter();
  if (!ready) return null;
  return (
    <div className="space-y-2">
      <div className={cn(GROUP, ROW, "hover:bg-transparent")}>
        <span id="newsletter-setting" className="min-w-0 flex-1">
          {t("setting")}
        </span>
        <Switch
          checked={choice?.optedIn ?? false}
          onCheckedChange={(on) => void save(on)}
          disabled={state === "busy"}
          aria-labelledby="newsletter-setting"
          aria-describedby="newsletter-about"
        />
      </div>
      <p id="newsletter-about" className="rp-small rp-measure px-4 text-rp-muted">
        {t("body")}
      </p>
      {state === "failed" ? <p role="alert" className="rp-small px-4 text-destructive">{t("failed")}</p> : null}
    </div>
  );
}
