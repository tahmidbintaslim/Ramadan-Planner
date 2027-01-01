import { createFileRoute, redirect } from "@tanstack/react-router";

// The calendar moved to Reminders; old links and bookmarks keep working.
export const Route = createFileRoute("/_app/settings/connections")({
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/reminders", search: search as never, hash: "calendar", replace: true });
  },
});
