"use client";

import { useState } from "react";
import { Copy, Search, Share2 } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { SourceLink } from "@/components/shared/source-link";
import { useShareText } from "@/hooks/use-share-text";
import type { Hadith } from "@/lib/hadith";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { matchesText } from "@/lib/quran-search";
import { DuaActions } from "@/components/duas/dua-actions";

/** What a search looks in. */
export const hadithWords = (h: Hadith, lang: "bn" | "en") => [h.title[lang], h.text[lang], h.source[lang]].join(" ");

/** /hadith: sourced hadiths by topic, with a search. Each reads title, Arabic, meaning, then grade and source. */
export function HadithPage({ hadiths }: { hadiths: readonly Hadith[] }) {
  const t = useTranslations("hadith");
  const locale = useLocale();
  const lang = locale.startsWith("bn") ? "bn" : "en";
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);

  const topics = [...new Set(hadiths.map((h) => h.topic[lang]))];
  const shown = hadiths.filter(
    (h) =>
      (topic === null || h.topic[lang] === topic) &&
      (query.trim() === "" || matchesText(hadithWords(h, lang), query)),
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="rp-large-title text-rp-ink">{t("title")}</h1>

      <div className="relative">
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

      {topics.length > 1 ? (
        <div role="group" aria-label={t("topics")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <Chip selected={topic === null} onClick={() => setTopic(null)}>
            {t("allTopics")}
          </Chip>
          {topics.map((name) => (
            <Chip key={name} selected={topic === name} onClick={() => setTopic(name)}>
              {name}
            </Chip>
          ))}
        </div>
      ) : null}

      <p role="status" className="rp-small text-rp-muted">
        {shown.length > 0 ? t("count", { count: lang === "en" ? shown.length : formatLocalizedNumber(shown.length, locale) }) : t("noResults")}
      </p>
      {shown.map((h) => (
        <HadithCard key={h.id} hadith={h} lang={lang} />
      ))}
      <p className="rp-caption text-rp-muted">{t("credit")}</p>
    </div>
  );
}

interface HadithCardProps {
  hadith: Hadith;
  lang: "bn" | "en";
  headingLevel?: "h2" | "h3";
  /** On /duas the card also has the star. */
  asDua?: boolean;
}

export function HadithCard({ hadith: h, lang, headingLevel: Heading = "h2", asDua = false }: HadithCardProps) {
  const t = useTranslations("hadith");
  const { copy, share } = useShareText();
  const title = h.title[lang];
  const source = `${t("grade", { grade: h.grade[lang] })} · ${t("source", { source: h.source[lang] })}`;
  const reference = <SourceLink href={h.url}>{source}</SourceLink>;
  // What leaves the app is always the whole hadith with its grade, source and publisher.
  const text = () => [title, h.arabic, h.text[lang], `${source}\n${t("credit")}\n${h.url}`].join("\n\n");
  return (
    <section
      aria-labelledby={`hadith-${h.id}`}
      data-testid={`hadith-${h.id}`}
      className="flex flex-col gap-3 rounded-rp-lg bg-rp-surface p-5 text-rp-ink shadow-rp-soft"
    >
      <Heading id={`hadith-${h.id}`} className="rp-row font-semibold">
        {title}
      </Heading>
      <p lang="ar" dir="rtl" className="font-arabic text-[24px] leading-[48px] [overflow-wrap:anywhere]">
        {h.arabic}
      </p>
      <p className="rp-reading-small">{h.text[lang]}</p>
      <p className="rp-caption text-rp-gold-text">{reference}</p>
      {asDua ? (
        <DuaActions id={`hadith-${h.id}`} title={title} text={text} />
      ) : (
        <div className="-mb-2 -ms-2 flex">
          <Button variant="ghost" size="icon" aria-label={t("copy", { title })} onClick={() => void copy(text())}>
            <Copy className="size-5" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" aria-label={t("share", { title })} onClick={() => void share(text())}>
            <Share2 className="size-5" aria-hidden />
          </Button>
        </div>
      )}
    </section>
  );
}
