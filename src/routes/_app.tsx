import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { PlaceSeedProvider } from "@/components/providers/place-seed-provider";
import { loadPlaceSeed } from "@/lib/load-place-seed";

// Pathless layout replacing src/app/(app)/layout.tsx: authenticated shell (header, sidebar, mobile nav).
export const Route = createFileRoute("/_app")({
  // noindex keeps app pages out of results; follow still lets crawlers reach the public pages they link to.
  head: () => ({ meta: [{ name: "robots", content: "noindex, follow" }] }),
  // Full page loads: the visitor's place from its cookie, with its times where the page shows them.
  loader: ({ location }) => loadPlaceSeed(location.pathname),
  component: AppLayout,
});

function AppLayout() {
  return (
    <PlaceSeedProvider seed={Route.useLoaderData()}>
      <AppShell>
        <Outlet />
      </AppShell>
    </PlaceSeedProvider>
  );
}
