"use client";

import { useEffect, useState, type ComponentType } from "react";
import { usePathname } from "@/hooks/use-pathname";
import { closeSettings, useSettingsPopup } from "@/lib/settings-popup";

const load = () => import("./settings-popup-sheet").then((m) => m.SettingsPopupSheet);
/** Called when the browser is idle, so the popup opens at once, also without a connection. */
export const preloadSettingsPopup = () => void load().catch(() => {});

/** In the root, so every page can open it. The screens themselves load with the first opening. */
export function SettingsPopup() {
  const { open } = useSettingsPopup();
  const pathname = usePathname();
  const [Sheet, setSheet] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!open || Sheet) return;
    load().then(
      (loaded) => setSheet(() => loaded),
      () => closeSettings(),
    );
  }, [open, Sheet]);
  // A row that leads to another page.
  useEffect(() => void closeSettings(), [pathname]);
  return Sheet ? <Sheet /> : null;
}
