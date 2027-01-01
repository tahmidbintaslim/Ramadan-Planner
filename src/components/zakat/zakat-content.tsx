"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { AlertIcon, CalculatorIcon, CheckCircleIcon } from "@/components/icons/islamic-icons";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DIVIDER } from "@/components/settings/location-prayer-card";
import { cn } from "@/lib/utils";
import { useLocalTodayISO } from "@/hooks/use-local-day";
import { FITRA_CHECKED, FITRA_NOTICES_URL, FITRA_YEAR, currentFitra, fitraTotal, type AnnouncedFitra } from "@/lib/fitra";
import { formatLocalizedNumber, parseLocalizedNumber } from "@/lib/locale-number";

/** A typed amount in either digit set; empty or invalid counts as 0. */
function asNumber(v: string): number {
  const n = parseLocalizedNumber(v);
  return n !== null && n >= 0 ? n : 0;
}

interface AmountField {
  id: string;
  label: string;
  value: string;
  set: (v: string) => void;
  placeholder: string;
  describedBy?: string;
  /** Counts are whole numbers. */
  whole?: boolean;
}

function AmountRows({ fields }: { fields: readonly AmountField[] }) {
  return (
    <ul className="overflow-hidden rounded-rp-md bg-rp-surface">
      {fields.map((field) => (
        <li key={field.id} className={cn(DIVIDER, "flex min-h-[52px] flex-wrap items-center gap-x-3 px-4 py-1")}>
          <label htmlFor={field.id} className="rp-row text-rp-ink">
            {field.label}
          </label>
          <Input
            id={field.id}
            inputMode={field.whole ? "numeric" : "decimal"}
            autoComplete="off"
            placeholder={field.placeholder}
            value={field.value}
            onChange={(e) => field.set(e.target.value)}
            aria-describedby={field.describedBy}
            className="h-11 min-w-0 flex-[1_1_9rem] border-0 bg-transparent px-0 text-end dark:bg-transparent tabular-nums shadow-none focus-visible:ring-2 focus-visible:ring-rp-focus"
          />
        </li>
      ))}
    </ul>
  );
}

const money = (value: number, locale: string) =>
  formatLocalizedNumber(value, locale, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true });

/** Fitra: people x the rate the person types. `announced` is this year's official rate, or null while unpublished. */
export function FitraSection({ announced }: { announced: AnnouncedFitra | null }) {
  const t = useTranslations("zakat");
  const locale = useLocale();
  const [people, setPeople] = useState("");
  const [rate, setRate] = useState("");
  const total = fitraTotal(people, rate);
  const n = (v: number) => formatLocalizedNumber(v, locale);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD-u-nu-beng" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(iso));

  return (
    <section id="fitra" aria-labelledby="fitra-title" className="scroll-mt-20 space-y-3">
      <h2 id="fitra-title" className="rp-h2 text-rp-ink">
        {t("fitraTitle")}
      </h2>
      <div id="fitra-rate" data-testid="fitra-rate" className="rp-small rp-measure text-rp-ink">
        <p>
          {announced
            ? t("fitraPublished", {
                year: n(announced.hijriYear),
                lowest: formatLocalizedNumber(announced.lowest, locale, { useGrouping: true }),
                highest: formatLocalizedNumber(announced.highest, locale, { useGrouping: true }),
                date: date(announced.announced),
              })
            : t("fitraUnpublished", { year: n(FITRA_YEAR), date: date(FITRA_CHECKED) })}
        </p>
        <a
          href={announced?.sourceUrl ?? FITRA_NOTICES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center text-rp-accent underline underline-offset-4"
        >
          {t("fitraSource")}
        </a>
      </div>
      <AmountRows
        fields={[
          { id: "fitra-people", label: t("fitraPeople"), value: people, set: setPeople, placeholder: t("fitraPeoplePlaceholder"), whole: true },
          { id: "fitra-per-person", label: t("fitraPerPerson"), value: rate, set: setRate, placeholder: t("amountPlaceholder"), describedBy: "fitra-rate" },
        ]}
      />
      <dl className="flex items-baseline justify-between gap-4 rounded-rp-md bg-rp-surface p-4">
        <dt className="rp-headline text-rp-ink">{t("fitraTotal")}</dt>
        <dd className="rp-h2 tabular-nums text-rp-accent" data-testid="fitra-total" aria-live="polite">
          {total === null ? "—" : money(total, locale)}
        </dd>
      </dl>
    </section>
  );
}

export function ZakatContent() {
  const tNav = useTranslations("nav");
  const tZakat = useTranslations("zakat");
  const locale = useLocale();
  const todayISO = useLocalTodayISO();

  const [cash, setCash] = useState("");
  const [gold, setGold] = useState("");
  const [investments, setInvestments] = useState("");
  const [debts, setDebts] = useState("");
  // No sample nisab: it depends on today's gold or silver price, which the app does not assume. Until the user
  // enters it, nothing is called due or below nisab.
  const [nisab, setNisab] = useState("");

  const totalAssets = asNumber(cash) + asNumber(gold) + asNumber(investments);
  const netZakatable = Math.max(0, totalAssets - asNumber(debts));
  const nisabValue = asNumber(nisab);
  const nisabKnown = nisabValue > 0;
  const isEligible = nisabKnown && netZakatable >= nisabValue;
  const zakatDue = isEligible ? netZakatable * 0.025 : 0;
  const formatMoney = (value: number) => money(value, locale);

  const amount = tZakat("amountPlaceholder");
  // Grouped rows (Figma page 12, D9): assets, then debts, then the nisab with its basis.
  const groups: { id: string; title: string; fields: AmountField[] }[] = [
    {
      id: "assets",
      title: tZakat("groupAssets"),
      fields: [
        { id: "cash", label: tZakat("fieldCash"), value: cash, set: setCash, placeholder: amount },
        { id: "gold", label: tZakat("fieldGold"), value: gold, set: setGold, placeholder: amount },
        { id: "investments", label: tZakat("fieldInvestments"), value: investments, set: setInvestments, placeholder: amount },
      ],
    },
    { id: "debts", title: tZakat("groupDebts"), fields: [{ id: "debts", label: tZakat("fieldDebts"), value: debts, set: setDebts, placeholder: amount }] },
    {
      id: "nisab",
      title: tZakat("groupNisab"),
      fields: [{ id: "nisab", label: tZakat("fieldNisab"), value: nisab, set: setNisab, placeholder: tZakat("nisabPlaceholder"), describedBy: "nisab-hint" }],
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 min-[1000px]:max-w-none">
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{tNav("zakat")}</h1>
        <a href="#fitra" className="rp-small inline-flex min-h-11 items-center text-rp-accent underline underline-offset-4">
          {tZakat("fitraTitle")}
        </a>
      </div>

      {/* From 1000 px the result stays in view beside the amounts being typed. */}
      <div className="flex flex-col gap-8 min-[1000px]:grid min-[1000px]:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)] min-[1000px]:items-start min-[1000px]:gap-6">
        <div className="contents min-[1000px]:sticky min-[1000px]:top-8 min-[1000px]:order-2 min-[1000px]:block">
          <section className="space-y-3 rounded-rp-md bg-rp-surface p-4" data-testid="zakat-summary">
            <dl className="space-y-1">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="rp-small text-rp-muted">{tZakat("totalAssets")}</dt>
                <dd className="rp-row tabular-nums text-rp-ink">{formatMoney(totalAssets)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="rp-small text-rp-muted">{tZakat("netZakatable")}</dt>
                <dd className="rp-row tabular-nums text-rp-ink">{formatMoney(netZakatable)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-rp-rule pt-2">
                <dt className="rp-headline text-rp-ink">{tZakat("zakatDue")}</dt>
                <dd className="rp-h2 tabular-nums text-rp-accent">{nisabKnown ? formatMoney(zakatDue) : "—"}</dd>
              </div>
            </dl>
            {!nisabKnown ? (
              <p className="rp-small flex items-center gap-2 rounded-rp-md bg-rp-page px-3 py-2 text-rp-ink" data-testid="zakat-status" data-status="no-nisab">
                <AlertIcon size={20} className="shrink-0 text-rp-muted" />
                {tZakat("nisabNeeded")}
              </p>
            ) : isEligible ? (
              <p className="rp-small flex items-center gap-2 rounded-rp-md bg-rp-accent-tint px-3 py-2 text-rp-ink" data-testid="zakat-status" data-status="due">
                <CheckCircleIcon size={20} className="shrink-0 text-rp-accent" />
                {tZakat("eligibleDueNow", { amount: formatMoney(zakatDue) })}
              </p>
            ) : (
              <p className="rp-small flex items-center gap-2 rounded-rp-md bg-rp-gold-tint px-3 py-2 text-rp-ink" data-testid="zakat-status" data-status="below">
                <AlertIcon size={20} className="shrink-0 text-rp-gold-text" />
                {tZakat("belowNisabDue", { amount: formatMoney(zakatDue) })}
              </p>
            )}
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`zakat-${group.id}`} className="space-y-2">
              <h2 id={`zakat-${group.id}`} className="rp-caption px-4 text-rp-muted">
                {group.title}
              </h2>
              <AmountRows fields={group.fields} />
              {group.id === "nisab" ? (
                <p id="nisab-hint" className="rp-small rp-measure px-4 text-rp-muted" data-testid="nisab-hint">
                  {tZakat("nisabHint")}
                </p>
              ) : null}
            </section>
          ))}

          <Card className="px-5">
            <h2 className="rp-h2 flex items-center gap-2 text-rp-ink">
              <CalculatorIcon size={20} className="text-rp-accent" />
              {tZakat("calculationDemo")}
            </h2>
            <div className="rp-small space-y-1.5 text-rp-muted">
              <p>{tZakat("step1")}</p>
              <p className="font-medium text-rp-ink">
                = {formatMoney(asNumber(cash))} + {formatMoney(asNumber(gold))} + {formatMoney(asNumber(investments))} ={" "}
                {formatMoney(totalAssets)}
              </p>
              <p>{tZakat("step2")}</p>
              <p className="font-medium text-rp-ink">
                = {formatMoney(totalAssets)} - {formatMoney(asNumber(debts))} = {formatMoney(netZakatable)}
              </p>
              <p>{tZakat("step3")}</p>
              <p className="font-medium text-rp-ink">
                {tZakat("nisabCheck")}:{" "}
                {nisabKnown
                  ? `${formatMoney(netZakatable)} ${isEligible ? ">=" : "<"} ${formatMoney(nisabValue)}`
                  : tZakat("nisabUnknown")}
              </p>
            </div>
          </Card>

          <Card className="px-5">
            <h2 className="rp-h2 text-rp-ink">{tZakat("rulesTitle")}</h2>
            <ul className="rp-small rp-measure list-disc space-y-1 ps-5 text-rp-muted">
              <li>{tZakat("rule1")}</li>
              <li>{tZakat("rule2")}</li>
              <li>{tZakat("rule3")}</li>
              <li>{tZakat("rule4")}</li>
            </ul>
          </Card>

          <FitraSection announced={currentFitra(todayISO)} />
        </div>
      </div>
    </div>
  );
}
