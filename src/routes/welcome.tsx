import { createFileRoute, redirect } from "@tanstack/react-router";
import { requireAccount } from "@/lib/account-wall";
import { readStoredLocation } from "@/lib/user-location";
import { msg, pageHead, rootData } from "@/lib/seo";
import { WelcomeScreen } from "@/components/onboarding/welcome-screen";

// First-run onboarding (the visitor's place, no sign-up). Outside the app shell; a per-device step, so noindex and
// not in the sitemap. /today sends devices without a chosen place here (see needsOnboarding).

export const Route = createFileRoute("/welcome")({
  // A device that has finished onboarding never re-enters it (e.g. pressing back from Today).
  beforeLoad: (ctx) => {
    requireAccount(ctx);
    if (typeof window !== "undefined" && readStoredLocation() !== null) throw redirect({ to: "/today", replace: true });
  },
  head: ({ matches }) => {
    const root = rootData(matches);
    const h = pageHead({
      matches,
      title: msg(root, "onboarding", "metaTitle", "Welcome"),
      description: msg(root, "onboarding", "subtitle"),
    });
    return { ...h, meta: [...h.meta, { name: "robots", content: "noindex, follow" }] };
  },
  component: WelcomeScreen,
});
