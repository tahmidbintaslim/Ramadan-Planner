import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/components/landing/landing-page";
import { NativeReminders } from "@/components/reminders/native-reminders-loader";
import { PlaceSeedProvider } from "@/components/providers/place-seed-provider";
import { loadPlaceSeed } from "@/lib/load-place-seed";
import { msg, pageHead, rootData, safeJsonLd, webApplicationJsonLd } from "@/lib/seo";

export const Route = createFileRoute("/")({
  // The server's year for the footer, so the hydrating render matches the server HTML (see useFooterYear).
  // The render time too, so the server and hydrating renders share one clock (see useNowTick).
  // Server render only: the visitor's place's times today, else Dhaka's, so the first paint has real times.
  loader: async () => ({
    serverYear: new Date().getFullYear(),
    now: Date.now(),
    seed: await loadPlaceSeed("/"),
  }),
  head: ({ matches }) => {
    const root = rootData(matches);
    // Landing title = the app name (common.metaTitle, same as before); canonical is the site root.
    return pageHead({
      matches,
      canonicalPath: "/",
      description: msg(root, "common", "metaDescription"),
      scripts: [{ type: "application/ld+json", children: safeJsonLd(webApplicationJsonLd(root)) }],
    });
  },
  component: LandingRoute,
});

function LandingRoute() {
  const { serverYear, now, seed } = Route.useLoaderData();
  return (
    <PlaceSeedProvider seed={seed}>
      {/* The iPhone app opens here, outside the app shell. */}
      <NativeReminders />
      <LandingPage serverYear={serverYear} initialNow={new Date(now)} />
    </PlaceSeedProvider>
  );
}
