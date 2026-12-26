import { Copy, Share2, Star } from "lucide-react";
import { useMemo } from "react";
import { useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { useShareText } from "@/hooks/use-share-text";
import { useStoredRaw } from "@/hooks/use-shell-day";
import { DUA_FAVOURITES_EVENT, DUA_FAVOURITES_KEY, parseFavourites, toggleFavourite } from "@/lib/dua-favourites";
import { cn } from "@/lib/utils";

export function useDuaFavourites(): string[] {
  const raw = useStoredRaw(DUA_FAVOURITES_KEY, DUA_FAVOURITES_EVENT);
  return useMemo(() => parseFavourites(raw), [raw]);
}

/** Star, copy and share under one dua. `text` is what leaves the app: always the whole dua with its source. */
export function DuaActions({ id, title, text }: { id: string; title: string; text: () => string }) {
  const t = useTranslations("duas");
  const starred = useDuaFavourites().includes(id);
  const { copy, share } = useShareText();
  return (
    <div className="-mb-2 -ms-2 mt-1 flex">
      <Button variant="ghost" size="icon" aria-pressed={starred} aria-label={t("favourite", { title })} onClick={() => toggleFavourite(id)}>
        <Star className={cn("size-5", starred && "fill-current")} aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t("copy", { title })} onClick={() => void copy(text())}>
        <Copy className="size-5" aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t("share", { title })} onClick={() => void share(text())}>
        <Share2 className="size-5" aria-hidden />
      </Button>
    </div>
  );
}
