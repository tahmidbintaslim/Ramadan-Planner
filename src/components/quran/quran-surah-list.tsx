"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { GirihPattern } from "@/components/design/girih-pattern";
import { MihrabArch } from "@/components/design/mihrab-arch";
import { ChevronRightIcon, QuranIcon } from "@/components/icons/islamic-icons";
import { Bookmark, BookOpen, Search, X } from "lucide-react";
import type { SurahInfo } from "@/lib/quran";
import { cn } from "@/lib/utils";
import { AyahSearchResults } from "./ayah-search-results";
import { KhatamCard } from "./khatam-card";
import { QuranDownloadCard } from "./quran-download-card";
import { ROW, surahName } from "./surah-row";
import { useQuranBookmarks } from "@/hooks/use-quran-bookmarks";
import { JUZ_STARTS, juzStart } from "@/lib/juz";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { toggleBookmark } from "@/lib/quran-bookmarks";
import { lastReadHref, readLastRead, type LastRead } from "@/lib/quran-last-read";
import { MAX_QUERY, MIN_QUERY, matchesSurah, parseReference } from "@/lib/quran-search";
import { saveSurahList } from "@/lib/quran-offline";
import { SURAH_LIST_KEY, isFresh, setCached, useCached } from "@/lib/data-cache";

// Embedded fallback for the first 10 surahs (pre-seed safety net)
const FALLBACK_SURAHS: SurahInfo[] = [
  {
    surahNo: 1,
    nameArabic: "الفاتحة",
    nameArabicLong: "سُورَةُ ٱلْفَاتِحَةِ",
    nameEnglish: "Al-Faatiha",
    nameTranslation: "The Opening",
    nameBengali: "আল-ফাতিহা",
    revelationPlace: "Mecca",
    totalAyah: 7,
  },
  {
    surahNo: 2,
    nameArabic: "البقرة",
    nameArabicLong: "سورة البقرة",
    nameEnglish: "Al-Baqara",
    nameTranslation: "The Cow",
    nameBengali: "আল-বাকারা",
    revelationPlace: "Madina",
    totalAyah: 286,
  },
  {
    surahNo: 3,
    nameArabic: "آل عمران",
    nameArabicLong: "سورة آل عمران",
    nameEnglish: "Aal-i-Imraan",
    nameTranslation: "The Family of Imraan",
    nameBengali: "আলে ইমরান",
    revelationPlace: "Madina",
    totalAyah: 200,
  },
  {
    surahNo: 4,
    nameArabic: "النساء",
    nameArabicLong: "سورة النساء",
    nameEnglish: "An-Nisaa",
    nameTranslation: "The Women",
    nameBengali: "আন-নিসা",
    revelationPlace: "Madina",
    totalAyah: 176,
  },
  {
    surahNo: 5,
    nameArabic: "المائدة",
    nameArabicLong: "سورة المائدة",
    nameEnglish: "Al-Maaida",
    nameTranslation: "The Table Spread",
    nameBengali: "আল-মায়িদা",
    revelationPlace: "Madina",
    totalAyah: 120,
  },
  {
    surahNo: 6,
    nameArabic: "الأنعام",
    nameArabicLong: "سورة الأنعام",
    nameEnglish: "Al-An'aam",
    nameTranslation: "The Cattle",
    nameBengali: "আল-আনআম",
    revelationPlace: "Mecca",
    totalAyah: 165,
  },
  {
    surahNo: 7,
    nameArabic: "الأعراف",
    nameArabicLong: "سورة الأعراف",
    nameEnglish: "Al-A'raaf",
    nameTranslation: "The Heights",
    nameBengali: "আল-আরাফ",
    revelationPlace: "Mecca",
    totalAyah: 206,
  },
  {
    surahNo: 8,
    nameArabic: "الأنفال",
    nameArabicLong: "سورة الأنفال",
    nameEnglish: "Al-Anfaal",
    nameTranslation: "The Spoils of War",
    nameBengali: "আল-আনফাল",
    revelationPlace: "Madina",
    totalAyah: 75,
  },
  {
    surahNo: 9,
    nameArabic: "التوبة",
    nameArabicLong: "سورة التوبة",
    nameEnglish: "At-Tawba",
    nameTranslation: "The Repentance",
    nameBengali: "আত-তাওবা",
    revelationPlace: "Madina",
    totalAyah: 129,
  },
  {
    surahNo: 10,
    nameArabic: "يونس",
    nameArabicLong: "سورة يونس",
    nameEnglish: "Yunus",
    nameTranslation: "Jonah",
    nameBengali: "ইউনুস",
    revelationPlace: "Mecca",
    totalAyah: 109,
  },
];


const TABS = ["surah", "para", "bookmark"] as const;

const NUMBER =
  "flex size-10 shrink-0 items-center justify-center rounded-full bg-rp-accent-tint text-[14px] font-semibold text-rp-accent";

/** One place in the Quran (a juz's start or a bookmark): a badge, a title, the surah and ayah, and a link there. */
function PlaceRow({ at, surah, badge, title }: { at: LastRead; surah: SurahInfo | undefined; badge: ReactNode; title?: string }) {
  const t = useTranslations("quranReader");
  const locale = useLocale();
  const name = surahName(surah, locale) ?? t("surahFallback", { n: formatLocalizedNumber(at.surah, locale) });
  const ayah = t("lastReadAyah", { n: formatLocalizedNumber(at.ayah, locale) });
  return (
    <Link href={lastReadHref(at)} className={cn(ROW, "min-w-0 flex-1")}>
      <span aria-hidden="true" className={NUMBER}>{badge}</span>
      <span className="min-w-0 flex-1">
        <span className="rp-row block text-rp-ink">{title ?? name}</span>
        <span className="rp-caption block text-rp-muted">{title ? `${name} · ${ayah}` : ayah}</span>
      </span>
      <ChevronRightIcon size={20} aria-hidden="true" className="shrink-0 text-rp-muted" />
    </Link>
  );
}

function LastReadCard({ surah, lastRead: saved }: { surah: SurahInfo | undefined; lastRead: LastRead }) {
  const t = useTranslations("quranReader");
  // Never point past the end of the surah (stale or hand-edited storage).
  const lastRead: LastRead = surah ? { ...saved, ayah: Math.max(1, Math.min(saved.ayah, surah.totalAyah)) } : saved;
  const locale = useLocale();
  const name = surahName(surah, locale) ?? t("surahFallback", { n: formatLocalizedNumber(lastRead.surah, locale) });

  return (
    <section
      aria-label={t("lastRead")}
      data-testid="last-read-card"
      className="relative overflow-hidden rounded-rp-lg p-5 text-white shadow-rp-soft"
      style={{ background: "var(--rp-gradient-quran)" }}
    >
      <GirihPattern opacity={0.08} className="text-white" />
      <MihrabArch className="pointer-events-none absolute -right-4 bottom-0 h-full w-auto text-white" />
      <div className="relative flex items-start gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-white/10 text-rp-gold">
          <QuranIcon size={56} />
        </span>
        <div className="min-w-0 space-y-1">
          <p className="rp-caption text-white">{t("lastRead")}</p>
          <h2 className="rp-h2 truncate text-white">{name}</h2>
          <p className="rp-small text-white">{t("lastReadAyah", { n: formatLocalizedNumber(lastRead.ayah, locale) })}</p>
        </div>
      </div>
      <Link
        href={lastReadHref(lastRead)}
        className="relative mt-4 inline-flex min-h-12 items-center gap-2 rounded-rp-full bg-black/25 px-5 text-[14px] font-semibold text-white outline-none transition-colors hover:bg-black/35 focus-visible:ring-[3px] focus-visible:ring-white"
      >
        {t("continueReading")}
        <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}

interface QuranSurahListProps {
  /** From the route loader: renders the full list on the server; empty falls back to fetching. */
  initialSurahs?: SurahInfo[];
  /** The search in the address (?q=), so going back from an ayah returns to the results. */
  initialQuery?: string;
  /** Called with the settled query, a moment after the typing stops. */
  onQuery?: (query: string) => void;
}

export function QuranSurahList({ initialSurahs = [], initialQuery = "", onQuery }: QuranSurahListProps) {
  const t = useTranslations("quranReader");
  const locale = useLocale();
  const hasList = initialSurahs.length > 0;
  // Without the loader's list: the shared data cache (filled by an earlier visit), else /api/quran, else the first ten.
  const cached = useCached<SurahInfo[]>(hasList ? null : SURAH_LIST_KEY);
  const surahs = hasList ? initialSurahs : (cached.data ?? FALLBACK_SURAHS);
  const loading = !hasList && cached.data === undefined && !cached.error;
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [lastRead, setLastRead] = useState<LastRead | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("surah");
  const bookmarks = useQuranBookmarks();

  // localStorage is read after mount so the server and first client render agree (no card until known).
  useEffect(() => {
    // Reading the device's storage after mount (see above) is a response to external state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLastRead(readLastRead());
  }, []);

  // A server-rendered list seeds the cache, so the next visit's loader needs no request.
  useEffect(() => {
    if (hasList && !isFresh(SURAH_LIST_KEY)) setCached(SURAH_LIST_KEY, initialSurahs);
  }, [hasList, initialSurahs]);

  useEffect(() => void saveSurahList(surahs), [surahs]);

  // Surah names filter at once; the ayah search waits until the typing stops.
  useEffect(() => {
    const next = searchQuery.trim();
    if (next === query) return;
    const timer = setTimeout(() => {
      setQuery(next);
      onQuery?.(next);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, query, onQuery]);

  const searching = searchQuery.trim() !== "";
  const filteredSurahs = searching ? surahs.filter((surah) => matchesSurah(surah, searchQuery)) : surahs;
  const reference = searching ? parseReference(searchQuery, surahs) : null;
  // A bare number is a surah or half a reference ("2:"), not words.
  const hasWords = !reference && searchQuery.trim().length >= MIN_QUERY && !/^[\d০-৯\s:ঃ./-]+$/.test(searchQuery);

  const surahAt = (at: LastRead) => surahs.find((s) => s.surahNo === at.surah);

  const surahList = (
    <Card className="gap-0 overflow-hidden py-0">
      {loading ? (
        <div role="status" aria-label={t("loading")} className="divide-y divide-rp-rule">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex min-h-16 items-center gap-3 px-4">
              <Skeleton className="size-10 rounded-full" />
              <Skeleton className="h-5 w-40" />
            </div>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-rp-rule" data-testid="surah-list">
          {filteredSurahs.map((surah) => (
            <li key={surah.surahNo}>
              <Link
                href={`/quran/${surah.surahNo}`}
                className={ROW}
              >
                <span aria-hidden="true" className={NUMBER}>
                  {formatLocalizedNumber(surah.surahNo, locale)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="rp-row block break-words text-rp-ink">
                    <span className="sr-only">{formatLocalizedNumber(surah.surahNo, locale)}. </span>
                    {surahName(surah, locale)}
                  </span>
                  {/* Wraps instead of "মাদানি · ২০০ আ…" at 320 px and large text. */}
                  <span className="rp-caption block text-rp-muted">
                    {surah.revelationPlace === "Mecca" ? t("meccan") : t("medinan")} ·{" "}
                    {formatLocalizedNumber(surah.totalAyah, locale)} {t("ayahs")}
                  </span>
                </span>
                <span className="font-quran shrink-0 text-[20px] leading-[32px] text-rp-ink" dir="rtl" lang="ar">
                  {surah.nameArabic}
                </span>
                <ChevronRightIcon size={20} aria-hidden="true" className="shrink-0 text-rp-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="space-y-1">
        <h1 className="rp-large-title text-rp-ink">{t("listTitle")}</h1>
        <p className="rp-small text-rp-muted">
          {t("listCaption", { count: formatLocalizedNumber(surahs.length, locale) })}
        </p>
      </div>

      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-rp-muted" />
        <Input
          type="search"
          aria-label={t("searchPlaceholder")}
          placeholder={t("searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          maxLength={MAX_QUERY}
          className="h-12 rounded-rp-full border-rp-input bg-rp-surface pl-11"
        />
      </div>

      {searching ? (
        <>
          {reference ? (
            <Card className="gap-0 overflow-hidden py-0" data-testid="reference-result">
              <PlaceRow at={reference} surah={surahAt(reference)} badge={<BookOpen className="size-5" />} />
            </Card>
          ) : null}
          {filteredSurahs.length > 0 ? (
            <>
              <p role="status" className="rp-small text-rp-muted">
                {t("found", { count: formatLocalizedNumber(filteredSurahs.length, locale) })}
              </p>
              {surahList}
            </>
          ) : reference || hasWords ? null : (
            <p role="status" className="py-8 text-center text-rp-muted">{t("noResults")}</p>
          )}
          {hasWords && query.length >= MIN_QUERY ? <AyahSearchResults key={query} query={query} surahs={surahs} /> : null}
        </>
      ) : (
        <>
          {lastRead ? <LastReadCard surah={surahAt(lastRead)} lastRead={lastRead} /> : null}

          <div role="group" aria-label={t("tabsLabel")} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            {TABS.map((id) => (
              <Chip key={id} selected={tab === id} onClick={() => setTab(id)}>
                {t(`tab.${id}`)}
              </Chip>
            ))}
          </div>

          {tab === "para" ? (
            <>
              <KhatamCard />
              <Card className="gap-0 overflow-hidden py-0">
                <ul className="divide-y divide-rp-rule" data-testid="juz-list">
                  {JUZ_STARTS.map((_, i) => {
                    const n = formatLocalizedNumber(i + 1, locale);
                    const at = juzStart(i + 1);
                    return (
                      <li key={n}>
                        <PlaceRow at={at} surah={surahAt(at)} badge={n} title={t("juz", { n })} />
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </>
          ) : tab === "bookmark" ? (
            bookmarks.length === 0 ? (
              <p className="py-8 text-center text-rp-muted">{t("noBookmarks")}</p>
            ) : (
              <Card className="gap-0 overflow-hidden py-0">
                <ul className="divide-y divide-rp-rule" data-testid="bookmark-list">
                  {bookmarks.map((at) => (
                    <li key={lastReadHref(at)} className="flex items-center">
                      <PlaceRow at={at} surah={surahAt(at)} badge={<Bookmark className="size-5" />} />
                      <Button variant="ghost" size="icon" className="me-2 size-11 shrink-0" aria-label={t("removeBookmark")} onClick={() => toggleBookmark(at)}>
                        <X className="size-5" aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          ) : (
            <>
              <QuranDownloadCard />
              {surahList}
            </>
          )}
        </>
      )}
    </div>
  );
}
