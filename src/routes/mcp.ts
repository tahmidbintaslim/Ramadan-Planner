// POST /mcp: the public MCP server for AI assistants. Logic in src/server/mcp.ts; per-IP limit in
// src/server/api/rate-limited.ts.
import { createFileRoute } from "@tanstack/react-router";
import { rateLimitedMcp } from "@/server/api/rate-limited";
import { mcpMethodNotAllowed } from "@/server/mcp";

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      POST: ({ request }) => rateLimitedMcp(request),
      GET: mcpMethodNotAllowed,
      DELETE: mcpMethodNotAllowed,
    },
  },
});
