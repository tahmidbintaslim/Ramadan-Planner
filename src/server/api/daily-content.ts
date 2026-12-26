// Server-only handler for GET /api/daily-content, ported from src/app/api/daily-content/route.ts.
import "@tanstack/react-start/server-only";
import { featureOn } from "@/config/features";
import { guarded, json } from "./http";

// Short, so a text an admin retires or corrects leaves the CDN within ten minutes.
export const DAILY_CONTENT_CACHE_CONTROL = "public, s-maxage=300, stale-while-revalidate=300";

function errorResponse(status: number, code: string, message: string) {
  return json(
    { ok: false, error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function handleDailyContent(request: Request): Promise<Response> {
  return guarded("api/daily-content", () => run(request));
}

async function run(request: Request): Promise<Response> {
  // The UI hides this feature until its content has been reviewed. Direct requests must do the same.
  if (!featureOn("dailyContent")) {
    return errorResponse(404, "feature_disabled", "Daily content is not available");
  }

  const dayParam = new URL(request.url).searchParams.get("day");
  const day = Number.parseInt(dayParam ?? "1", 10);

  if (!Number.isInteger(day) || day < 1 || day > 30) {
    return errorResponse(400, "invalid_day", "Day must be between 1 and 30");
  }

  let content;
  try {
    // Lazy import so a missing or broken database config is caught here too
    const { prisma } = await import("@/lib/prisma");
    content = await prisma.dailyContent.findUnique({
      // Approved rows only (#33). Before migration 013 the column is missing: the read throws, the answer is the 503
      // below, and Home keeps its own verified ayah.
      where: { day, reviewStatus: "approved" },
      select: {
        day: true,
        ayahAr: true,
        ayahBn: true,
        ayahEn: true,
        ayahRef: true,
        hadithBn: true,
        hadithEn: true,
        hadithRef: true,
        duaAr: true,
        duaBn: true,
        duaEn: true,
        dayTaskBn: true,
        dayTaskEn: true,
      },
    });
  } catch (error) {
    console.error("[api/daily-content] database read failed", error);
    return errorResponse(503, "unavailable", "Daily content is temporarily unavailable");
  }

  if (!content) {
    return errorResponse(404, "not_found", "No content found for this day");
  }

  return json(
    { ok: true, data: content },
    { headers: { "Cache-Control": DAILY_CONTENT_CACHE_CONTROL } },
  );
}
