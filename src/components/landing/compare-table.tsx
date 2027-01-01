import { useState } from "react";
import { Check, Minus, X } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";
import { BrandMark } from "@/components/icons/brand-mark";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";

const play = (id: string) => `https://play.google.com/store/apps/details?id=${id}`;

/** The other apps, in column order. Icons and every value below come from their Google Play listings on the date in `cmpNote`. */
const OTHERS = [
  { name: "Muslim Bangla", icon: "/home/apps/muslim-bangla.webp", href: play("com.tos.namajtime") },
  { name: "Muslims Day", icon: "/home/apps/muslims-day.webp", href: play("theoaktroop.appoframadan") },
  { name: "Muslim Pro", icon: "/home/apps/muslim-pro.webp", href: play("com.bitsmedia.android.muslimpro") },
  { name: "Sadiq", icon: "/home/apps/sadiq.webp", href: play("com.greentech.sadiq") },
  { name: "Pillars", icon: "/home/apps/pillars.webp", href: play("com.pillars.pillars") },
] as const;

// "+" good, "-" not, "?" the listing doesn't say. After the sign: the text's key under landing.cmp.
const [YES, NO, UNSAID] = ["+yes", "-no", "?unsaid"];
/** These say no more than their sign does, so only screen readers get the words. */
const SIGN_ONLY = [YES, NO, UNSAID];
const ROWS = [
  { key: "ads", ours: YES, others: [NO, "-halalAds", "-withPremium", YES, YES] },
  { key: "purchases", ours: YES, others: [YES, NO, NO, YES, YES] },
  { key: "bengali", ours: YES, others: [YES, YES, YES, YES, UNSAID] },
  { key: "ramadan", ours: "+official2027", others: [UNSAID, "+official2027", UNSAID, "+fastingTimes", UNSAID] },
  { key: "tracking", ours: "+amalAndPrayers", others: ["+amalTracker", "+missed", UNSAID, "+goals", "+prayersAndFasts"] },
  { key: "quran", ours: YES, others: [YES, YES, YES, YES, UNSAID] },
  { key: "source", ours: YES, others: [UNSAID, UNSAID, UNSAID, UNSAID, UNSAID] },
  { key: "store", ours: "-browserForNow", others: [YES, YES, YES, YES, YES] },
];

const SIGN = {
  "+": { Icon: Check, className: "bg-rp-accent-tint text-rp-accent" },
  "-": { Icon: X, className: "bg-rp-gold-tint text-rp-gold-text" },
  "?": { Icon: Minus, className: "bg-rp-page text-rp-muted" },
} as const;

function Value({ value }: { value: string }) {
  const t = useTranslations("landing");
  const { Icon, className } = SIGN[value[0] as keyof typeof SIGN];
  return (
    <span className="flex flex-col items-center gap-1.5">
      <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-rp-full", className)}>
        <Icon size={16} strokeWidth={2.5} />
      </span>
      <span className={cn("text-balance", SIGN_ONLY.includes(value) && "sr-only")}>{t(`cmp.${value.slice(1)}`)}</span>
    </span>
  );
}

/** Ramadan Planner beside five other apps: all of them from the regular width up, one at a time (chips) below it. */
export function CompareTable() {
  const t = useTranslations("landing");
  const tCommon = useTranslations("common");
  const [picked, setPicked] = useState(0);
  const other = (i: number) => cn("px-2 py-3 text-center align-middle medium:p-4", i !== picked && "hidden regular:table-cell");
  const ours = "bg-rp-accent-tint/50 px-2 py-3 text-center align-middle medium:p-4";

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t("cmpPick")} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 regular:hidden">
        {OTHERS.map((app, i) => (
          <Chip key={app.name} className="ps-3" selected={i === picked} onClick={() => setPicked(i)}>
            <img src={app.icon} alt="" width={24} height={24} loading="lazy" className="size-6 rounded-[6px]" />
            {app.name}
          </Chip>
        ))}
      </div>
      <div className="overflow-hidden rounded-rp-xl bg-rp-surface">
        <table aria-labelledby="compare-title" className="rp-small w-full table-fixed border-collapse text-rp-ink">
          <thead>
            <tr>
              <td className="w-[34%] p-3 regular:w-[18%]" />
              <th scope="col" className={cn(ours, "align-top font-semibold text-rp-accent")}>
                <span className="flex flex-col items-center gap-2">
                  <span className="grid size-11 place-items-center rounded-rp-md bg-rp-surface">
                    <BrandMark size={28} />
                  </span>
                  {tCommon("appName")}
                </span>
              </th>
              {OTHERS.map((app, i) => (
                <th key={app.name} scope="col" className={cn(other(i), "align-top font-semibold")}>
                  <a
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 flex-col items-center gap-2 rounded-rp-sm underline decoration-rp-strong underline-offset-4 hover:text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
                  >
                    <img src={app.icon} alt="" width={44} height={44} loading="lazy" className="size-11 rounded-rp-md" />
                    {app.name}
                  </a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key} className="rp-reveal border-t border-rp-rule">
                <th scope="row" className="p-3 text-start align-middle font-semibold medium:p-4">
                  {t(`cmpRow.${row.key}`)}
                </th>
                <td className={cn(ours, "font-semibold")}>
                  <Value value={row.ours} />
                </td>
                {row.others.map((value, i) => (
                  <td key={OTHERS[i].name} className={other(i)}>
                    <Value value={value} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="rp-small rp-measure text-rp-muted">{t("cmpNote")}</p>
    </div>
  );
}
