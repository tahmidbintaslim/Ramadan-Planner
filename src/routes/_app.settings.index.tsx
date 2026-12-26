import { createFileRoute, redirect } from "@tanstack/react-router";
import { navHead } from "@/lib/seo";
import { SettingsContent } from "@/components/settings/settings-content";

export const Route = createFileRoute("/_app/settings/")({
  // Google's sign-in comes back to /settings?google=<result>; the result belongs to the calendar screen.
  beforeLoad: ({ search }) => {
    if ("google" in search) {
      throw redirect({ to: "/settings/$section", params: { section: "connections" }, search: search as never, replace: true });
    }
  },
  head: navHead("settings"),
  component: SettingsContent,
});
