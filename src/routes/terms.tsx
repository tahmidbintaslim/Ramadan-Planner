import { createFileRoute } from "@tanstack/react-router";
import { TermsPage } from "@/components/landing/site-pages";
import { msg, pageHead, rootData } from "@/lib/seo";

// Public site page: indexable and in the sitemap.
export const Route = createFileRoute("/terms")({
  loader: () => ({ serverYear: new Date().getFullYear() }),
  head: ({ matches }) => {
    const root = rootData(matches);
    return pageHead({
      matches,
      canonicalPath: "/terms",
      title: msg(root, "terms", "title", "Terms of use"),
      description: msg(root, "terms", "metaDescription"),
    });
  },
  component: function TermsRoute() {
    return <TermsPage serverYear={Route.useLoaderData().serverYear} />;
  },
});
