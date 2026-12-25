import { createFileRoute } from "@tanstack/react-router";
import { pageHead, msg, rootData } from "@/lib/seo";
import { TimetableScreen } from "@/components/timetable/timetable-screen";
import { prefetchTimetable } from "@/lib/prefetch-app-data";

// Public and in the sitemap: overrides the `_app` noindex like /quran does. The server render carries the
// timetable of the visitor's place (the _app loader's place seed), else Dhaka's, so crawlers and first paint see real times.
export const Route = createFileRoute("/_app/timetable")({
  head: ({ matches }) => {
    const root = rootData(matches);
    const h = pageHead({
      matches,
      title: msg(root, "timetablePage", "metaTitle", "Ramadan timetable"),
      description: msg(root, "timetablePage", "metaDescription"),
      canonicalPath: "/timetable",
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  // Client navigation: warm the shared data cache on link intent and never block.
  loader: () => prefetchTimetable(),
  component: () => <TimetableScreen />,
});
