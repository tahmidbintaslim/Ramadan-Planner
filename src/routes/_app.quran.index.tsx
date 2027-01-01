import { useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { pageHead, msg, rootData } from "@/lib/seo";
import { QuranSurahList } from "@/components/quran/quran-surah-list";
import { getSurahList } from "@/actions/quran-page";
import { fetchCached, SURAH_LIST_KEY } from "@/lib/data-cache";
import { MAX_QUERY } from "@/lib/quran-search";
import type { SurahInfo } from "@/lib/quran";

// `index` so the Task 6 sibling `_app.quran.$surah.tsx` does not turn this into a layout that needs an Outlet.
export const Route = createFileRoute("/_app/quran/")({
  // ?q= keeps the search in the address, so Back from an ayah returns to its results.
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    // The router parses "36" and "true" as JSON values.
    const q = search.q === undefined ? "" : String(search.q).slice(0, MAX_QUERY);
    return q ? { q } : {};
  },
  // Public, in the sitemap: overrides the `_app` noindex like the surah pages do.
  head: ({ matches }) => {
    const root = rootData(matches);
    const h = pageHead({
      matches,
      title: msg(root, "quranReader", "metaTitle", "Quran"),
      description: msg(root, "quranReader", "subtitle"),
      canonicalPath: "/quran",
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  // In the browser the shared data cache answers a revisit (and a link-intent preload) without a request.
  loader: () => (typeof window === "undefined" ? getSurahList() : fetchCached<SurahInfo[]>(SURAH_LIST_KEY, getSurahList).catch(() => [])),
  component: QuranListRoute,
});

function QuranListRoute() {
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const onQuery = useCallback(
    (query: string) => void navigate({ search: query ? { q: query } : {}, replace: true, resetScroll: false }),
    [navigate],
  );
  return <QuranSurahList initialSurahs={Route.useLoaderData()} initialQuery={q} onQuery={onQuery} />;
}
