import { createFileRoute } from "@tanstack/react-router";
import { pageHead, msg, rootData } from "@/lib/seo";
import { featureOn } from "@/config/features";
import { DuasPage } from "@/components/duas/duas-page";

// Public and in the sitemap (overrides the `_app` noindex like /timetable): the sourced Ramadan duas are static.
export const Route = createFileRoute("/_app/duas")({
  head: ({ matches }) => {
    const root = rootData(matches);
    const h = pageHead({
      matches,
      title: msg(root, "duas", "metaTitle", "Ramadan duas"),
      description: msg(root, "duas", "metaDescription"),
      canonicalPath: "/duas",
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  // Its own chunk, loaded only when the group is on.
  loader: async () => (featureOn("quranDuas") ? (await import("@/lib/quran-duas")).QURAN_DUAS : []),
  component: DuasRoute,
});

function DuasRoute() {
  return <DuasPage quranDuas={Route.useLoaderData()} />;
}
