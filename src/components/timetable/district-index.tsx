import { Link } from "@/components/shared/link";
import { Card } from "@/components/ui/card";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { DIVISIONS, districtName } from "@/lib/districts";

/** The 64 districts by division, each linking to its own sehri and iftar timetable. */
export function DistrictIndex() {
  const t = useTranslations("timetablePage");
  const locale = useLocale();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{t("districtsTitle")}</h1>
        <p className="rp-body text-rp-muted">{t("districtsBody")}</p>
      </div>
      {DIVISIONS.map(({ town, districts }) => (
        <section key={town.id} aria-labelledby={`division-${town.id}`} className="space-y-2">
          <h2 id={`division-${town.id}`} className="rp-headline text-rp-ink">
            {t("division", { name: districtName(town, locale) })}
          </h2>
          <Card className="rounded-rp-lg px-2 py-2">
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] medium:grid-cols-3">
              {districts.map((d) => (
                <li key={d.id}>
                  <Link
                    href={`/sehri-iftar/${d.id}`}
                    className="rp-body flex min-h-11 items-center rounded-rp-input px-3 text-rp-ink hover:bg-rp-accent-tint hover:text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
                  >
                    {districtName(d, locale)}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  );
}
