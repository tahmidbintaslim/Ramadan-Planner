import { createFileRoute } from "@tanstack/react-router";
import { pageHead, msg, rootData } from "@/lib/seo";
import { HadithPage } from "@/components/hadith/hadith-page";
import { ComingSoonPage } from "@/components/shared/coming-soon-page";
import { featureOn } from "@/config/features";

// While hadith is switched off (src/config/features.ts) this is a calm coming-soon page: it is noindex (the `_app`
// layout), no menu or sitemap lists it, and the texts are not in the browser files (import.meta.env.HADITH, vite.config.ts).
export const Route = createFileRoute("/_app/hadith/")({
  loader: async () => (import.meta.env.HADITH ? (await import("@/lib/hadith")).HADITHS : null),
  head: ({ matches }) => {
    const root = rootData(matches);
    const title = msg(root, "hadith", "title", "Hadith");
    if (!featureOn("hadith")) return pageHead({ matches, title });
    const h = pageHead({ matches, title, description: msg(root, "hadith", "intro"), canonicalPath: "/hadith" });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  component: HadithRoute,
});

function HadithRoute() {
  const hadiths = Route.useLoaderData();
  return hadiths ? <HadithPage hadiths={hadiths} /> : <ComingSoonPage titleKey="hadith" />;
}
