import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { SettingsSection } from "@/components/settings/settings-sections";
import { SETTINGS_SECTION_TITLES, isSettingsSection } from "@/lib/settings-popup";
import { msg, pageHead, rootData } from "@/lib/seo";

/** Screens that are now switches on the settings list itself. */
const ON_THE_LIST = ["language", "appearance"];

// The screens the settings rows open: /settings/prayer-times, /settings/account, ...
export const Route = createFileRoute("/_app/settings/$section")({
  beforeLoad: ({ params }) => {
    if (ON_THE_LIST.includes(params.section)) throw redirect({ to: "/settings", replace: true });
    if (!isSettingsSection(params.section)) throw notFound();
  },
  head: ({ matches, params }) => {
    if (!isSettingsSection(params.section)) return {};
    const [ns, key] = SETTINGS_SECTION_TITLES[params.section];
    return pageHead({ matches, title: msg(rootData(matches), ns, key, params.section) });
  },
  component: function SettingsSectionRoute() {
    const { section } = Route.useParams();
    return isSettingsSection(section) ? <SettingsSection key={section} id={section} /> : null;
  },
});
