"use client";

import { useState } from "react";
import { ImageDown } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { shareCardFile, shareFile, type ShareCard } from "@/lib/share-card";
import { track } from "@/lib/track";

/** Makes the sehri and iftar picture and opens the share sheet; without one (most desktops) it downloads the picture. */
export function ShareCardButton({
  card,
  path,
  className,
}: {
  /** Built on tap; null while the times are loading. */
  card: Omit<ShareCard, "appName" | "link"> | null;
  /** The page the shared link opens. */
  path: string;
  className?: string;
}) {
  const t = useTranslations("shareCard");
  const tCommon = useTranslations("common");
  const [busy, setBusy] = useState(false);

  async function share() {
    if (!card) return;
    setBusy(true);
    track("timetable_share");
    const url = `${window.location.origin}${path}`;
    try {
      const file = await shareCardFile({ ...card, appName: tCommon("appName"), link: url.replace(/^https?:\/\//, "") });
      if ((await shareFile(file, `${card.title} · ${card.place}\n${url}`)) === "saved") toast.success(t("saved"));
    } catch {
      toast.error(t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="soft" className={className} disabled={!card || busy} onClick={share} data-testid="share-card">
      <ImageDown aria-hidden="true" />
      {t("button")}
    </Button>
  );
}
