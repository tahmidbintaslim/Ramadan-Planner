import { createFileRoute } from "@tanstack/react-router";
import { getSiteUrl } from "@/server/site-url";
import { llmsTxt, ROBOTS_HEADERS, seoBaseUrl } from "@/server/seo-files";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: () => new Response(llmsTxt(seoBaseUrl(getSiteUrl())), { headers: ROBOTS_HEADERS }),
    },
  },
});
