import { createFileRoute, redirect } from "@tanstack/react-router";
import { navHead } from "@/lib/seo";
import { SettingsContent } from "@/components/settings/settings-content";

export const Route = createFileRoute("/_app/settings/")({
  // Google's sign-in comes back to /settings?google=<result>; the result belongs to the calendar part of Reminders.
  beforeLoad: ({ search }) => {
    if ("google" in search) {
      throw redirect({ to: "/reminders", search: search as never, hash: "calendar", replace: true });
    }
  },
  head: navHead("settings"),
  component: SettingsContent,
});
