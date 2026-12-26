import { toast } from "sonner";
import { useTranslations } from "@/i18n/use-intl";

/** Copy a text, or open the device's share sheet with it (copies where there is none). Says how it went. */
export function useShareText() {
  const t = useTranslations("shareText");
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("failed"));
    }
  };
  const share = async (text: string) => {
    if (typeof navigator.share !== "function") return copy(text);
    try {
      await navigator.share({ text });
    } catch (e) {
      // The visitor closing the share sheet is not an error.
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast.error(t("failed"));
    }
  };
  return { copy, share };
}
