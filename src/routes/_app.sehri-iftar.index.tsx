import { createFileRoute } from "@tanstack/react-router";
import { getDistrictTimetable } from "@/actions/timetable";
import { DistrictIndex } from "@/components/timetable/district-index";
import { digits } from "@/components/timetable/timetable-logic";
import { DEFAULT_DISTRICT_ID } from "@/lib/districts";
import { fillMsg, msg, pageHead, rootData } from "@/lib/seo";

// Public: links to the 64 district timetables.
export const Route = createFileRoute("/_app/sehri-iftar/")({
  loader: async () => ({ year: (await getDistrictTimetable(DEFAULT_DISTRICT_ID))?.days[0]?.gregorianDate.slice(-4) ?? "" }),
  head: ({ loaderData, matches }) => {
    const root = rootData(matches);
    const values = { year: digits(loaderData?.year ?? "", root?.locale === "en" ? "en" : "bn") };
    const h = pageHead({
      matches,
      title: fillMsg(msg(root, "timetablePage", "districtsMetaTitle"), values),
      description: fillMsg(msg(root, "timetablePage", "districtsMetaDescription"), values),
      canonicalPath: "/sehri-iftar",
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  component: DistrictIndex,
});
