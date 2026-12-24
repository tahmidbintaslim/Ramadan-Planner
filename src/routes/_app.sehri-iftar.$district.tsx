import { createFileRoute, notFound } from "@tanstack/react-router";
import { getDistrictTimetable } from "@/actions/timetable";
import { TimetableScreen } from "@/components/timetable/timetable-screen";
import { ddmmyyyyToISO, digits, formatClock, formatDayMonth } from "@/components/timetable/timetable-logic";
import { districtById, districtName } from "@/lib/districts";
import { fillMsg, msg, pageHead, rootData, safeJsonLd } from "@/lib/seo";

// One public, indexable timetable per district ("সিলেট জেলার সেহরি ও ইফতারের সময়সূচি"), in the sitemap.
export const Route = createFileRoute("/_app/sehri-iftar/$district")({
  loader: async ({ params }) => {
    const timetable = await getDistrictTimetable(params.district);
    if (!timetable) throw notFound();
    return { id: params.district, timetable };
  },
  head: ({ loaderData, matches }) => {
    const district = districtById(loaderData?.id);
    if (!loaderData || !district) return {};
    const root = rootData(matches);
    const locale = root?.locale === "en" ? "en" : "bn";
    const name = districtName(district, locale);
    const first = loaderData.timetable.days[0];
    const values = {
      district: name,
      year: digits(first.gregorianDate.slice(-4), locale),
      hijri: digits(loaderData.timetable.hijriYear, locale),
      date: formatDayMonth(ddmmyyyyToISO(first.gregorianDate), locale),
      sehri: formatClock(first.sehri, locale),
      iftar: formatClock(first.iftar, locale),
    };
    const path = `/sehri-iftar/${district.id}`;
    const site = root?.siteUrl ?? "";
    const lang = locale === "en" ? "?lang=en" : "";
    const h = pageHead({
      matches,
      title: fillMsg(msg(root, "timetablePage", "districtMetaTitle", name), values),
      description: fillMsg(msg(root, "timetablePage", "districtMetaDescription"), values),
      canonicalPath: path,
      scripts: [
        {
          type: "application/ld+json",
          children: safeJsonLd({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: msg(root, "timetablePage", "districtsTitle"), item: `${site}/sehri-iftar${lang}` },
              { "@type": "ListItem", position: 2, name, item: `${site}${path}${lang}` },
            ],
          }),
        },
      ],
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  component: function DistrictRoute() {
    const { id, timetable } = Route.useLoaderData();
    return <TimetableScreen key={id} initial={timetable} district={districtById(id)} />;
  },
});
