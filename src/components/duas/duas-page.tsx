"use client";

import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Search, Star } from "lucide-react";
import { useState, type ComponentType } from "react";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { CrescentIcon, DatesIcon, DuaIcon, QuranIcon, IshaIcon, type IconProps } from "@/components/icons/islamic-icons";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { DUAS, DUA_CATEGORIES, duasIn, type DuaCategory } from "@/lib/duas";
import type { QuranDua, QuranDuaTopic } from "@/lib/quran-duas";
import { matchesText } from "@/lib/quran-search";
import { HadithCard, hadithWords } from "@/components/hadith/hadith-page";
import type { Hadith } from "@/lib/hadith";
import { DuaCard } from "./dua-card";
import { DuasTabs } from "./duas-tabs";
import { useDuaFavourites } from "./dua-actions";
import { QuranDuaCard, useQuranDuaTitle } from "./quran-dua-card";

const CATEGORY_ICONS: Record<DuaCategory, ComponentType<IconProps>> = {
  sehri: CrescentIcon,
  iftar: DatesIcon,
  lastTen: IshaIcon,
};

const TILE =
  // h-full via flex: a two-line label ("সেহরি ও নিয়ত" at 360 px) made one card taller than its row.
  "flex min-h-[96px] flex-1 flex-col items-center justify-center gap-1.5 rounded-rp-md border border-rp-input bg-rp-surface px-2 py-3 text-center text-rp-ink shadow-rp-soft outline-none transition-colors hover:bg-rp-accent-tint/60 focus-visible:ring-[3px] focus-visible:ring-ring";

/**
 * /duas: the app's sourced Ramadan duas by moment (সেহরি ও নিয়ত, ইফতার, শেষ দশক) and, once a scholar has approved them,
 * duas for every day (hadiths) and from the Quran, by topic. Category cards with counts jump to their section; the search and the starred filter show
 * one list instead. Each dua reads Arabic, transliteration (where there is one), meaning, then the reference line.
 */
interface DuasPageProps {
  quranDuas?: readonly QuranDua[];
  dailyDuas?: readonly Hadith[];
}

export function DuasPage({ quranDuas = [], dailyDuas = [] }: DuasPageProps) {
  const t = useTranslations("duas");
  const tQuran = useTranslations("quranReader");
  const tHadith = useTranslations("hadith");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [starredOnly, setStarredOnly] = useState(false);
  const [dailyTopic, setDailyTopic] = useState(0);
  const [topic, setTopic] = useState<QuranDuaTopic | null>(null);
  const lang = locale.startsWith("bn") ? "bn" : "en";
  const favourites = useDuaFavourites();
  const quranTitle = useQuranDuaTitle();
  const count = (n: number) => t("count", { count: locale === "en" ? n : formatLocalizedNumber(n, locale) });

  const filtering = query.trim() !== "" || starredOnly;
  const shown = (id: string, text: () => string) =>
    (!starredOnly || favourites.includes(id)) && (query.trim() === "" || matchesText(text(), query));
  const foundDuas = filtering
    ? DUAS.filter(({ id }) =>
        shown(id, () => (["title", "when", "translit", "meaning", "reference"] as const).map((k) => t(`items.${id}.${k}`)).join(" ")),
      )
    : [];
  const foundQuran = filtering
    ? quranDuas.filter((d) =>
        shown(d.ref, () => [quranTitle(d), t(`topic.${d.topic}`), ...d.ayahs.flatMap((a) => [a.bengali, a.english])].join(" ")),
      )
    : [];
  const foundDaily = filtering ? dailyDuas.filter((h) => shown(`hadith-${h.id}`, () => `${h.topic[lang]} ${hadithWords(h, lang)}`)) : [];
  const found = foundDuas.length + foundDaily.length + foundQuran.length;
  const dailyTopics = [...new Set(dailyDuas.map((h) => h.topic[lang]))];
  const topics = [...new Set(quranDuas.map((d) => d.topic))];
  const groups = [
    ...DUA_CATEGORIES.map((cat) => ({ id: cat as string, label: t(`cat.${cat}`), Icon: CATEGORY_ICONS[cat], n: duasIn(cat).length })),
    ...(dailyDuas.length > 0 ? [{ id: "daily", label: t("cat.daily"), Icon: DuaIcon, n: dailyDuas.length }] : []),
    ...(quranDuas.length > 0 ? [{ id: "quran", label: t("cat.quran"), Icon: QuranIcon, n: quranDuas.length }] : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <DuasTabs current="/duas" intro={t("intro")} />

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-[1_1_220px]">
          <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-rp-muted" />
          <Input
            type="search"
            aria-label={t("search")}
            placeholder={t("search")}
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            className="h-12 rounded-rp-full border-rp-input bg-rp-surface pl-11"
          />
        </div>
        <Chip selected={starredOnly} onClick={() => setStarredOnly((on) => !on)}>
          <Star aria-hidden="true" className={starredOnly ? "fill-current" : undefined} />
          {t("favourites")}
        </Chip>
      </div>

      {filtering ? (
        <>
          <p role="status" className="rp-small text-rp-muted">
            {found > 0
              ? count(found)
              : starredOnly && favourites.length === 0
                ? t("noFavourites")
                : t("noResults")}
          </p>
          {foundDuas.map((dua) => (
            <DuaCard key={dua.id} id={dua.id} headingLevel="h2" showWhen actions testId={`dua-${dua.id}`} />
          ))}
          {foundDaily.map((h) => (
            <HadithCard key={h.id} hadith={h} lang={lang} asDua />
          ))}
          {foundQuran.map((dua) => (
            <QuranDuaCard key={dua.ref} dua={dua} headingLevel="h2" />
          ))}
        </>
      ) : (
        <>
          <nav aria-label={t("categories")}>
            <ul className={groups.length > 3 ? "grid grid-cols-2 gap-3 sm:grid-cols-4" : "grid grid-cols-3 gap-3"}>
              {groups.map(({ id, label, Icon, n }) => (
                <li key={id} className="flex">
                  <a href={`#duas-${id}`} className={TILE}>
                    <span className="flex size-10 items-center justify-center rounded-rp-full bg-rp-accent-tint text-rp-accent">
                      <Icon size={22} />
                    </span>
                    <span className="rp-small font-semibold">{label}</span>
                    <span className="rp-caption text-rp-muted">{count(n)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {DUA_CATEGORIES.map((cat) => (
            <section key={cat} id={`duas-${cat}`} aria-labelledby={`duas-${cat}-title`} className="flex scroll-mt-4 flex-col gap-3">
              <h2 id={`duas-${cat}-title`} className="rp-h2 text-rp-ink">
                {t(`cat.${cat}`)}
              </h2>
              {duasIn(cat).map((dua) => (
                <DuaCard key={dua.id} id={dua.id} headingLevel="h3" showWhen actions testId={`dua-${dua.id}`} />
              ))}
            </section>
          ))}

          {dailyDuas.length > 0 ? (
            <section id="duas-daily" aria-labelledby="duas-daily-title" className="flex scroll-mt-4 flex-col gap-3">
              <h2 id="duas-daily-title" className="rp-h2 text-rp-ink">
                {t("cat.daily")}
              </h2>
              <div role="group" aria-label={t("topics")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                {dailyTopics.map((name, i) => (
                  <Chip key={name} selected={dailyTopic === i} onClick={() => setDailyTopic(i)}>
                    {name}
                  </Chip>
                ))}
              </div>
              {dailyDuas
                .filter((h) => h.topic[lang] === dailyTopics[dailyTopic])
                .map((h) => (
                  <HadithCard key={h.id} hadith={h} lang={lang} headingLevel="h3" asDua />
                ))}
              <p className="rp-caption text-rp-muted">{tHadith("credit")}</p>
            </section>
          ) : null}

          {quranDuas.length > 0 ? (
            <section id="duas-quran" aria-labelledby="duas-quran-title" className="flex scroll-mt-4 flex-col gap-3">
              <h2 id="duas-quran-title" className="rp-h2 text-rp-ink">
                {t("cat.quran")}
              </h2>
              <p className="rp-small text-rp-muted">{t("quranNote")}</p>
              <div role="group" aria-label={t("topics")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
                <Chip selected={topic === null} onClick={() => setTopic(null)}>
                  {t("allTopics")}
                </Chip>
                {topics.map((id) => (
                  <Chip key={id} selected={topic === id} onClick={() => setTopic(id)}>
                    {t(`topic.${id}`)}
                  </Chip>
                ))}
              </div>
              {quranDuas
                .filter((d) => topic === null || d.topic === topic)
                .map((dua) => (
                  <QuranDuaCard key={dua.ref} dua={dua} headingLevel="h3" />
                ))}
              <p className="rp-caption text-rp-muted">{tQuran("translationCredit")}</p>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
