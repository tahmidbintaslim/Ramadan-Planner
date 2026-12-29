import { useState } from "react";
import { Check, Minus, X } from "lucide-react";
import { useTranslations } from "@/i18n/use-intl";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/utils";

const play = (id: string) => `https://play.google.com/store/apps/details?id=${id}`;

/** The other apps, in column order. Every value below is what that Google Play listing said on the date in `cmpNote`. */
const OTHERS = [
  { name: "Muslim Bangla", href: play("com.tos.namajtime") },
  { name: "Muslims Day", href: play("theoaktroop.appoframadan") },
  { name: "Muslim Pro", href: play("com.bitsmedia.android.muslimpro") },
  { name: "Sadiq", href: play("com.greentech.sadiq") },
  { name: "Pillars", href: play("com.pillars.pillars") },
] as const;

// "+" has it, "-" does not, "?" the listing doesn't say. After the sign: the text's key under landing.cmp.
const UNSAID = "?unsaid";
const ROWS = [
  { key: "ads", ours: "+none", others: ["-hasAds", "-halalAds", "-adsUnlessPremium", "+none", "+none"] },
  { key: "purchases", ours: "+none", others: ["+none", "-hasPurchases", "-hasPurchases", "+none", "+none"] },
  { key: "bengali", ours: "+yes", others: ["+yes", "+yes", "+yes", "+yes", UNSAID] },
  { key: "ramadan", ours: "+official2027", others: [UNSAID, "+official2026", UNSAID, "+fastingTimes", UNSAID] },
  { key: "tracking", ours: "+amalAndPrayers", others: [UNSAID, UNSAID, UNSAID, "+amalReminders", "+prayersAndFasts"] },
  { key: "quran", ours: "+yes", others: ["+yes", "+yes", "+yes", "+yes", UNSAID] },
  { key: "source", ours: "+onGithub", others: [UNSAID, UNSAID, UNSAID, UNSAID, UNSAID] },
  { key: "store", ours: "-browserForNow", others: ["+yes", "+yes", "+yes", "+yes", "+yes"] },
] as const;

const SIGN = {
  "+": { Icon: Check, className: "bg-rp-accent-tint text-rp-accent" },
  "-": { Icon: X, className: "bg-rp-gold-tint text-rp-gold-text" },
  "?": { Icon: Minus, className: "bg-rp-page text-rp-muted" },
} as const;

function Value({ value }: { value: string }) {
  const t = useTranslations("landing");
  const { Icon, className } = SIGN[value[0] as keyof typeof SIGN];
  return (
    <span className={cn("flex items-start gap-2", value[0] === "?" && "text-rp-muted")}>
      <span aria-hidden="true" className={cn("rp-pop grid size-6 shrink-0 place-items-center rounded-rp-full", className)}>
        <Icon size={16} strokeWidth={2.5} />
      </span>
      <span>{t(`cmp.${value.slice(1)}`)}</span>
    </span>
  );
}

/** Ramadan Planner beside five other apps: all of them from the regular width up, one at a time (chips) below it. */
export function CompareTable() {
  const t = useTranslations("landing");
  const tCommon = useTranslations("common");
  const [picked, setPicked] = useState(0);
  const other = (i: number) => cn("p-3 text-start align-top medium:p-4", i !== picked && "hidden regular:table-cell");
  const ours = "bg-rp-accent-tint/50 p-3 text-start align-top medium:p-4";

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t("cmpPick")} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 regular:hidden">
        {OTHERS.map((app, i) => (
          <Chip key={app.name} selected={i === picked} onClick={() => setPicked(i)}>
            {app.name}
          </Chip>
        ))}
      </div>
      <div className="overflow-hidden rounded-rp-xl bg-rp-surface">
        <table aria-labelledby="compare-title" className="rp-small w-full table-fixed border-collapse text-rp-ink">
          <thead>
            <tr>
              <td className="w-[28%] p-3 regular:w-[16%]" />
              <th scope="col" className={cn(ours, "font-semibold text-rp-accent")}>
                {tCommon("appName")}
              </th>
              {OTHERS.map((app, i) => (
                <th key={app.name} scope="col" className={cn(other(i), "font-semibold")}>
                  <a
                    href={app.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="-my-3 inline-flex min-h-11 items-center rounded-rp-sm underline decoration-rp-strong underline-offset-4 hover:text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
                  >
                    {app.name}
                  </a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.key} className="rp-reveal border-t border-rp-rule">
                <th scope="row" className="p-3 text-start align-top font-semibold medium:p-4">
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
