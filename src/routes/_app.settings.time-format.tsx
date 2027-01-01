import { createFileRoute, redirect } from "@tanstack/react-router";

// The clock format moved to Location & prayer times; old links and bookmarks keep working.
export const Route = createFileRoute("/_app/settings/time-format")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/$section", params: { section: "prayer-times" }, replace: true });
  },
});
