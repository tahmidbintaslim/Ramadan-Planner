import { createFileRoute } from "@tanstack/react-router";
import { navHead } from "@/lib/seo";
import { MyRamadanPage } from "@/components/progress/my-ramadan-page";
import { prefetchPlan } from "@/lib/prefetch-app-data";

// Private: noindex from the `_app` layout, and not in the sitemap.
export const Route = createFileRoute("/_app/progress")({
  head: navHead("progress"),
  loader: () => prefetchPlan(),
  component: MyRamadanPage,
});
