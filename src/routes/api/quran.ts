// GET /api/quran. Logic in src/server/api/quran.ts.
import { createFileRoute } from "@tanstack/react-router";
import { rateLimitedQuran } from "@/server/api/rate-limited";

export const Route = createFileRoute("/api/quran")({
  server: { handlers: { GET: ({ request }) => rateLimitedQuran(request) } },
});
