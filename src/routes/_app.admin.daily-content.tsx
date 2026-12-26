import { createFileRoute } from "@tanstack/react-router";
import { pageHead, msg, rootData } from "@/lib/seo";
import { getAdminAccessAction } from "@/actions/admin-access";
import { DailyContentAdminPage } from "@/components/admin/daily-content-admin";

export const Route = createFileRoute("/_app/admin/daily-content")({
  // Re-run on every visit: sign-in state can change between navigations.
  staleTime: 0,
  loader: () => getAdminAccessAction(),
  head: ({ matches }) => pageHead({ matches, title: msg(rootData(matches), "nav", "admin", "Admin") }),
  component: AdminDailyContentRoute,
});

function AdminDailyContentRoute() {
  return <DailyContentAdminPage access={Route.useLoaderData()} />;
}
