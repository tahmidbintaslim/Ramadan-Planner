import { createFileRoute, notFound } from "@tanstack/react-router";
import { msg, pageHead, rootData } from "@/lib/seo";
import { SETTINGS_SECTIONS, SettingsSection, isSettingsSection } from "@/components/settings/settings-sections";

// The screens the settings rows open: /settings/language, /settings/prayer-times, ...
export const Route = createFileRoute("/_app/settings/$section")({
  params: {
    parse: ({ section }) => {
      if (!isSettingsSection(section)) throw notFound();
      return { section };
    },
  },
  head: ({ matches, params }) => {
    if (!isSettingsSection(params.section)) return {};
    const [ns, key] = SETTINGS_SECTIONS[params.section].title;
    return pageHead({ matches, title: msg(rootData(matches), ns, key, params.section) });
  },
  component: function SettingsSectionRoute() {
    return <SettingsSection key={Route.useParams().section} id={Route.useParams().section} />;
  },
});
