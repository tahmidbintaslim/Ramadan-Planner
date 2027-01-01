import { createFileRoute } from "@tanstack/react-router";
import { digits } from "@/components/timetable/timetable-logic";
import { currentRamadan } from "@/lib/moon";
import { fillMsg, pageHead, msg, rootData } from "@/lib/seo";
import { TimetableScreen } from "@/components/timetable/timetable-screen";
import { prefetchTimetable } from "@/lib/prefetch-app-data";

// Public and in the sitemap: overrides the `_app` noindex like /quran does. The server render carries the
// timetable of the visitor's place (the _app loader's place seed), else Dhaka's, so crawlers and first paint see real times.
export const Route = createFileRoute("/_app/timetable")({
  head: ({ matches }) => {
    const root = rootData(matches);
    // The Ramadan the page lists: the next one once Eid has passed.
    const year = currentRamadan(new Date().toISOString().slice(0, 10), 0).startISO.slice(0, 4);
    const h = pageHead({
      matches,
      title: fillMsg(msg(root, "timetablePage", "metaTitle", "Ramadan timetable"), { year: digits(year, root?.locale === "en" ? "en" : "bn") }),
      description: msg(root, "timetablePage", "metaDescription"),
      canonicalPath: "/timetable",
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  // Client navigation: warm the shared data cache on link intent and never block.
  loader: () => prefetchTimetable(),
  component: () => <TimetableScreen />,
});
