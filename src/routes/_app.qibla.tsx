import { createFileRoute } from "@tanstack/react-router";
import { msg, pageHead, rootData } from "@/lib/seo";
import { QiblaContent } from "@/components/qibla/qibla-content";

// Public and in the sitemap, like /zakat: it needs no account and works out the direction on the device.
export const Route = createFileRoute("/_app/qibla")({
  head: ({ matches }) => {
    const root = rootData(matches);
    const h = pageHead({
      matches,
      title: msg(root, "qibla", "metaTitle", "Qibla direction"),
      description: msg(root, "qibla", "metaDescription"),
      canonicalPath: "/qibla",
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "index, follow" }] };
  },
  component: QiblaContent,
});
