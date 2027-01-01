"use client";

import { track } from "@/lib/track";
import { Fragment, useEffect, useState, useCallback, useRef } from "react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ALargeSmall,
  Bookmark,
  Copy,
  EllipsisVertical,
  ExternalLink,
  Share2,
  SlidersHorizontal,
  Play,
  SkipBack,
  SkipForward,
  Pause,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  ChevronDown,
} from "lucide-react";
import type { SurahDetail, QuranAyah, ReciterInfo } from "@/lib/quran";
import { scrollBehavior } from "@/lib/smooth-scroll";
import { cn } from "@/lib/utils";
import { useQuranBookmarks } from "@/hooks/use-quran-bookmarks";
import { toggleBookmark } from "@/lib/quran-bookmarks";
import { writeLastRead } from "@/lib/quran-last-read";
import { saveSurah } from "@/lib/quran-offline";
import { quranUrl } from "@/lib/quran-url";
import { formatLocalizedNumber } from "@/lib/locale-number";
import { ARABIC_SIZE_KEY } from "@/lib/sign-out-cleanup";
import { useShareText } from "@/hooks/use-share-text";
import { useStoredChoice } from "@/hooks/use-stored-choice";
import { toast } from "sonner";
import { ARABIC_SIZES, SPEEDS, ReaderSettingsSheet, type ReaderSettings } from "./reader-settings-sheet";
import { Switch } from "@/components/ui/switch";
import { featureOn } from "@/config/features";
import type { AyahWord } from "@/lib/quran-extras";
import { AyahWords, TafsirSheet, useQuranExtra } from "./quran-extras";

const BOTH_TRANSLATIONS_KEY = "rp_quran_both_translations";
const SPEED_KEY = "rp_quran_speed";
const TRANSLITERATION_KEY = "rp_quran_transliteration";
const WORDS_KEY = "rp_quran_words";

/** The translations to show: the UI language's (the other if it is missing), plus the other when both are on. */
export function translationsFor(
  ayah: { textBengali?: string | null; textEnglish?: string | null },
  bengaliFirst: boolean,
  both: boolean,
): ReadonlyArray<readonly ["bn" | "en", string]> {
  const bn = ["bn", ayah.textBengali ?? ""] as const;
  const en = ["en", ayah.textEnglish ?? ""] as const;
  const ordered = (bengaliFirst ? [bn, en] : [en, bn]).filter(([, text]) => text);
  return both ? ordered : ordered.slice(0, 1);
}

interface QuranReaderProps {
  surahNumber: number;
  /** Server-rendered text (no audio); shown at once while the full surah (with audio) loads. */
  initialText?: SurahDetail | null;
}

// Default reciter id (Mishary Rashid Al Afasy)
const DEFAULT_RECITER = "1";

/** The audio source names its reciters in English only. */
const RECITERS_BN: Record<number, string> = {
  1: "মিশারি রাশিদ আল-আফাসি",
  2: "আবু বকর আশ-শাতরি",
  3: "নাসের আল-কাতামি",
  4: "ইয়াসের আদ-দোসারি",
  5: "হানি আর-রিফাই",
};
const localReciterName = (r: ReciterInfo, locale: string) => (locale.startsWith("bn") && RECITERS_BN[r.id]) || r.name;

// Compact widths: an opaque mini-player docked on top of the tab bar (56px + 1px rule + safe area), full width, so it
// never floats over ayah text. Regular widths (side nav, no tab bar): an in-flow card. The wrapper's pb-32 keeps the
// last ayahs scrollable clear of the docked bar.
export const AUDIO_BAR_CLASS =
  "fixed inset-x-0 bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-30 mb-0 border-t border-rp-rule bg-rp-bar text-rp-ink regular:static regular:mb-6 regular:overflow-hidden regular:rounded-rp-lg regular:border-0 regular:bg-rp-surface regular:shadow-rp-soft";

export function QuranReader({ surahNumber, initialText = null }: QuranReaderProps) {
  const t = useTranslations("quranReader");
  const tNav = useTranslations("nav");
  const locale = useLocale();
  const showBengaliName = locale.startsWith("bn");
  // Translation in the UI language only, unless the reader asked for both (kept on this device).
  const [both, setBoth] = useStoredChoice(BOTH_TRANSLATIONS_KEY, ["0", "1"], "0");
  const bothTranslations = both === "1";
  const [arabicSize, setArabicSize] = useStoredChoice(ARABIC_SIZE_KEY, ARABIC_SIZES, 28);
  const [speed, setSpeed] = useStoredChoice(SPEED_KEY, SPEEDS, 1);
  const [repeat, setRepeat] = useState<ReaderSettings["repeat"]>(1);
  const [sleep, setSleep] = useState<ReaderSettings["sleep"]>(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [transliteration, setTransliteration] = useStoredChoice(TRANSLITERATION_KEY, ["0", "1"], "0");
  const [words, setWords] = useStoredChoice(WORDS_KEY, ["0", "1"], "0");
  const [tafsirAyah, setTafsirAyah] = useState<number | null>(null);
  const showTransliteration = featureOn("wordByWord") && transliteration === "1";
  const showWords = featureOn("wordByWord") && words === "1";
  const ayahWords = useQuranExtra<Record<number, AyahWord[]>>(showTransliteration || showWords ? `surah=${surahNumber}&extra=words&lang=${showBengaliName ? "bn" : "en"}` : null);
  const { copy, share } = useShareText();
  const bookmarks = useQuranBookmarks();
  const bookmarked = new Set(bookmarks.filter((b) => b.surah === surahNumber).map((b) => b.ayah));
  const [surah, setSurah] = useState<SurahDetail | null>(initialText);
  const [loading, setLoading] = useState(initialText === null);
  const hasText = initialText !== null;
  const [error, setError] = useState<string | null>(null);

  // Text-to-Speech is temporarily disabled. Keeping variables commented
  // in place so we can re-enable quickly in future without removing code.
  // const [isSpeaking, setIsSpeaking] = useState(false);
  // const [currentAyah, setCurrentAyah] = useState<number | null>(null);
  // const [isPaused, setIsPaused] = useState(false);
  // const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const ayahRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  // Audio recitation state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isAudioPaused, setIsAudioPaused] = useState(false);
  const [audioAyah, setAudioAyah] = useState<number | null>(null);
  // Reciter selection
  const [reciters, setReciters] = useState<ReciterInfo[]>([]);
  const [selectedReciter, setSelectedReciter] =
    useState<string>(DEFAULT_RECITER);

  useEffect(() => {
    // Load available reciters for the selector
    let mounted = true;
    (async () => {
      try {
        const res = await fetch("/api/quran?reciters=true");
        if (!res.ok) return;
        const data: ReciterInfo[] = await res.json();
        if (mounted && Array.isArray(data)) setReciters(data);
      } catch {
        // ignore
      }
    })();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        // Single request – DB returns Arabic, English, Bengali, and audio
        const res = await fetch(`/api/quran?surah=${surahNumber}`, { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) throw new Error("Failed to load surah");
        const data: SurahDetail = await res.json();
        setSurah(data);
        void saveSurah(data);
      } catch {
        setError(t("loadError"));
      } finally {
        setLoading(false);
      }
    }
    // With server text on screen only the audio links are missing (fetched per reciter below).
    if (!hasText) load();
    return () => {
      mounted = false;
    };
  }, [surahNumber, t, hasText]);

  // Server text has no audio: fetch just the chosen reciter's links (a failure only leaves play disabled).
  useEffect(() => {
    if (!hasText) return;
    const controller = new AbortController();
    fetch(`/api/quran?surah=${surahNumber}&audioReciter=${encodeURIComponent(selectedReciter)}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Record<string, QuranAyah["audio"][string] | null>>) : null))
      .then((links) => {
        if (!links) return;
        setSurah((prev) =>
          prev
            ? {
                ...prev,
                ayahs: prev.ayahs.map((a) => {
                  const entry = links[a.ayahNo];
                  return entry ? { ...a, audio: { ...a.audio, [selectedReciter]: entry } } : a;
                }),
              }
            : prev,
        );
      })
      .catch(() => {});
    return () => controller.abort();
  }, [hasText, surahNumber, selectedReciter]);

  // An opened surah stays readable without a connection.
  useEffect(() => {
    if (initialText) void saveSurah(initialText);
  }, [initialText]);

  // Cleanup speech & audio on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setIsPlayingAudio(false);
      setIsAudioPaused(false);
      setAudioAyah(null);
    };
  }, []);

  const scrollToAyah = useCallback((ayahNum: number) => {
    const el = ayahRefs.current.get(ayahNum);
    if (el) {
      el.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
    }
  }, []);

  // Remember where the reader is, on this device only, and only on real progress: the ayah being recited, or the
  // furthest-down ayah in view once the reader has scrolled. Merely opening a surah never overwrites the saved
  // position. The Quran list's "last read" card reads this.
  const surahLoaded = surah !== null;
  useEffect(() => {
    if (!surahLoaded || typeof IntersectionObserver === "undefined") return;
    let scrolled = false;
    const onScroll = () => {
      scrolled = true;
    };
    window.addEventListener("scroll", onScroll, { passive: true, once: true });
    const observer = new IntersectionObserver(
      (entries) => {
        if (!scrolled) return;
        let best = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const n = Number(e.target.id.replace("ayah-", ""));
          if (Number.isInteger(n) && n > best) best = n;
        }
        if (best > 0) writeLastRead({ surah: surahNumber, ayah: best });
      },
      { threshold: 0.6 },
    );
    document.querySelectorAll('[id^="ayah-"]').forEach((el) => observer.observe(el));
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [surahLoaded, surahNumber]);
  useEffect(() => {
    if (audioAyah !== null) writeLastRead({ surah: surahNumber, ayah: audioAyah });
  }, [audioAyah, surahNumber]);

  // "#ayah-N" (from the last-read card) scrolls to that ayah once the surah has rendered.
  useEffect(() => {
    if (!surahLoaded) return;
    const m = /^#ayah-(\d+)$/.exec(window.location.hash);
    if (m) scrollToAyah(Number(m[1]));
  }, [surahLoaded, scrollToAyah]);

  // Text-to-Speech implementation temporarily removed from runtime.
  // To re-enable, uncomment the state above and the functions below.
  /*
  // ── Text-to-Speech (browser) ──────────────────────────
  const speakAyah = useCallback((ayah: QuranAyah) => { ... }, [surah, scrollToAyah]);
  const stopSpeaking = useCallback(() => { ... }, []);
  const togglePause = useCallback(() => { ... }, [isPaused]);
  const startFromBeginning = useCallback(() => { ... }, [surah, speakAyah]);
  */

  // ── Audio recitation (from DB audio URLs) ──────────────
  // Auto-advance calls the latest playAudioAyah through this ref (a callback cannot reference itself while declared).
  // Read when an ayah ends, so a change takes effect on the ayah being recited.
  const repeatRef = useRef<number>(1);
  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);
  const playAudioAyahRef = useRef<((ayah: QuranAyah) => void) | null>(null);
  const playAudioAyah = useCallback(
    (ayah: QuranAyah, reciterId: string = selectedReciter) => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      // Pick the selected reciter's audio, fall back to default or any available reciter
      const audioEntry =
        ayah.audio[reciterId] ??
        ayah.audio[DEFAULT_RECITER] ??
        Object.values(ayah.audio)[0];

      if (!audioEntry) {
        toast.error(t("audioError"));
        return;
      }

      // Prefer originalUrl, fall back to url
      const audioUrl = audioEntry.originalUrl || audioEntry.url;
      let spareUrl = audioEntry.url === audioUrl ? "" : audioEntry.url;
      const audio = new Audio(audioUrl);
      audio.playbackRate = speed;
      audioRef.current = audio;
      let played = 1;
      setAudioAyah(ayah.ayahNo);
      setIsPlayingAudio(true);
      setIsAudioPaused(false);
      scrollToAyah(ayah.ayahNo);

      audio.onended = () => {
        if (played < repeatRef.current) {
          played += 1;
          audio.currentTime = 0;
          audio.play().catch(() => {});
          return;
        }
        // Auto-advance
        if (surah) {
          const nextAyah = surah.ayahs.find(
            (a) => a.ayahNo === ayah.ayahNo + 1,
          );
          if (nextAyah) {
            playAudioAyahRef.current?.(nextAyah);
          } else {
            setIsPlayingAudio(false);
            setIsAudioPaused(false);
            setAudioAyah(null);
          }
        }
      };

      audio.onpause = () => {
        if (!audio.ended) {
          setIsPlayingAudio(false);
          setIsAudioPaused(true);
        }
      };

      audio.onplay = () => {
        setIsPlayingAudio(true);
        setIsAudioPaused(false);
      };

      audio.onerror = () => {
        // The first host is down: try the other copy of the same recitation once.
        if (spareUrl) {
          audio.src = spareUrl;
          spareUrl = "";
          audio.playbackRate = speed;
          audio.play().catch(() => {});
          return;
        }
        setIsPlayingAudio(false);
        setIsAudioPaused(false);
        setAudioAyah(null);
        toast.error(t("audioError"));
      };

      // A failed load is reported by onerror.
      audio.play().catch(() => {});
    },
    [surah, scrollToAyah, selectedReciter, speed, t],
  );
  useEffect(() => {
    playAudioAyahRef.current = playAudioAyah;
  }, [playAudioAyah]);

  const pauseAudio = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, []);

  // Sleep timer: pause once, then off.
  useEffect(() => {
    if (sleep === 0) return;
    const timer = setTimeout(() => {
      pauseAudio();
      setSleep(0);
    }, sleep * 60_000);
    return () => clearTimeout(timer);
  }, [sleep, pauseAudio]);

  const resumeAudio = useCallback(async () => {
    if (audioRef.current && audioRef.current.paused) {
      try {
        await audioRef.current.play();
      } catch {
        // Ignore autoplay/security failures
      }
    }
  }, []);

  const toggleAyahPlayback = useCallback(
    (ayah: QuranAyah) => {
      const isCurrentAyah = audioAyah === ayah.ayahNo;

      if (isCurrentAyah && isPlayingAudio) {
        pauseAudio();
        return;
      }

      if (isCurrentAyah && isAudioPaused) {
        void resumeAudio();
        return;
      }

      playAudioAyah(ayah);
    },
    [
      audioAyah,
      isPlayingAudio,
      isAudioPaused,
      pauseAudio,
      resumeAudio,
      playAudioAyah,
    ],
  );

  const handleReciterChange = useCallback(
    (nextReciter: string) => {
      setSelectedReciter(nextReciter);

      if (!surah || audioAyah === null) return;
      if (!isPlayingAudio && !isAudioPaused) return;

      const ayah = surah.ayahs.find((item) => item.ayahNo === audioAyah);
      if (!ayah) return;

      playAudioAyah(ayah, nextReciter);
    },
    [surah, audioAyah, isPlayingAudio, isAudioPaused, playAudioAyah],
  );

  // ── Render ─────────────────────────────────────────────
  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64 mx-auto" />
        <Skeleton className="h-6 w-48 mx-auto" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
    );
  }

  if (error || !surah) {
    return (
      <div className="text-center py-12 space-y-4">
        <p className="text-destructive">{error || t("loadError")}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {t("retry")}
        </Button>
      </div>
    );
  }

  const reciterName = localReciterName(
    reciters.find((r) => String(r.id) === selectedReciter) ?? { id: Number(DEFAULT_RECITER), name: "Mishary Rashid Al Afasy" },
    locale,
  );
  const ayahReference = (ayah: QuranAyah) =>
    t("reference", {
      surah: (showBengaliName && surah.nameBengali) || surah.nameEnglish,
      n: formatLocalizedNumber(surahNumber, locale),
      ayah: formatLocalizedNumber(ayah.ayahNo, locale),
    });
  // The ayah as shown, always with its reference and translators.
  const ayahText = (ayah: QuranAyah) =>
    [
      ayah.textArabic,
      ...translationsFor(ayah, showBengaliName, bothTranslations).map(([, text]) => text),
      `${ayahReference(ayah)}\n${t("translationCredit")}\n${window.location.origin}/quran/${surahNumber}#ayah-${ayah.ayahNo}`,
    ].join("\n\n");
  const audioIndex = audioAyah === null ? -1 : surah.ayahs.findIndex((a) => a.ayahNo === audioAyah);

  return (
    <div className="space-y-6 max-w-3xl mx-auto pb-32 regular:pb-0">
      {/* Header */}
      <div className="flex flex-col items-center gap-2">
        {/* Figma B1: a labelled back link ("‹ কুরআন"), not a bare arrow nobody reads as "back to the list". */}
        <div className="flex w-full items-center justify-between">
          <Link
            href="/quran"
            className="rp-row -ms-2 inline-flex min-h-11 items-center gap-1 rounded-rp-sm px-2 text-rp-accent outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
          >
            <ChevronLeft className="size-5 rtl:rotate-180" aria-hidden="true" />
            {tNav("quran")}
          </Link>
          <Button variant="ghost" size="icon" className="-me-2" onClick={() => setSettingsOpen(true)} aria-label={t("settings")} title={t("settings")}>
            <ALargeSmall className="size-6" aria-hidden />
          </Button>
        </div>
        <div className="text-center min-w-0 w-full">
          <h1 className="rp-h1">
            {showBengaliName
              ? (surah.nameBengali || surah.nameEnglish)
              : surah.nameEnglish}
          </h1>
          <p className="font-quran text-[24px] leading-[48px]" dir="rtl" lang="ar">
            {surah.nameArabicLong || surah.nameArabic}
          </p>
          {/* The meaning exists in English only, so the Bengali page leaves it out. */}
          {showBengaliName ? null : <p className="text-sm text-muted-foreground">{surah.nameTranslation}</p>}
          <p className="text-xs text-muted-foreground">{t("translationCredit")}</p>
          {showTransliteration || showWords ? <p className="text-xs text-muted-foreground">{t("wordsCredit")}</p> : null}
          {ayahWords.failed ? <p role="alert" className="rp-small text-rp-ink">{t("extraError")}</p> : null}
          <div className="flex items-center justify-center gap-2 mt-1 flex-wrap">
            <Badge variant="outline">
              {formatLocalizedNumber(surah.totalAyah, locale)} {t("ayahs")}
            </Badge>
            <Badge variant="outline">
              {surah.revelationPlace === "Mecca" ? t("meccan") : t("medinan")}
            </Badge>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  aria-haspopup="listbox"
                >
                  <span className="hidden sm:inline">{t("reciter")}:</span>
                  <span className="inline-block align-middle">
                    {reciterName}
                  </span>
                  <ChevronDown className="h-4 w-4 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-[min(95vw,18rem)] sm:w-72"
              >
                <DropdownMenuLabel>{t("reciter")}</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={selectedReciter}
                  onValueChange={handleReciterChange}
                >
                  {(reciters.length > 0
                    ? reciters
                    : [
                        {
                          id: Number(DEFAULT_RECITER),
                          name: "Mishary Rashid Al Afasy",
                        },
                      ]
                  ).map((reciter) => (
                    <DropdownMenuRadioItem
                      key={reciter.id}
                      value={String(reciter.id)}
                    >
                      {localReciterName(reciter, locale)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <label className="mt-2 flex items-center justify-center gap-3 rp-small text-rp-muted">
            {t("bothTranslations")}
            <Switch checked={bothTranslations} onCheckedChange={(on) => setBoth(on ? "1" : "0")} data-testid="both-translations" />
          </label>
        </div>
      </div>

      {/* Mini-player (Figma page 12, B1/B2): position, surah · reciter, previous / play-pause / next. */}
      <div data-quran-audio-bar="" className={AUDIO_BAR_CLASS}>
        {/* Progress through the surah, as a hairline on the bar's top edge. */}
        <div aria-hidden className="h-0.5 bg-rp-rule">
          <div
            className="h-full bg-rp-accent transition-[width] duration-300"
            style={{ width: `${((audioIndex + 1) / surah.ayahs.length) * 100}%` }}
          />
        </div>
        <div className="mx-auto flex w-full max-w-3xl items-center gap-1 px-4 py-2 sm:gap-3">
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="rp-row truncate font-semibold text-rp-ink">
              {audioAyah === null
                ? t("listenRecitation")
                : t("ayahOf", {
                    n: formatLocalizedNumber(audioAyah, locale),
                    total: formatLocalizedNumber(surah.ayahs.length, locale),
                  })}
            </p>
            <p className="rp-small truncate text-rp-muted">
              {showBengaliName ? surah.nameBengali || surah.nameEnglish : surah.nameEnglish} ·{" "}
              {reciterName}
            </p>
          </div>
          <Button
            size="icon"
            variant="ghost"
            disabled={audioIndex <= 0}
            onClick={() => playAudioAyah(surah.ayahs[audioIndex - 1])}
            aria-label={t("previousAyah")}
            title={t("previousAyah")}
            className="size-11"
          >
            <SkipBack className="size-6" aria-hidden />
          </Button>
          <Button
            size="icon"
            onClick={() => {
              if (isPlayingAudio) pauseAudio();
              else if (isAudioPaused) void resumeAudio();
              else {
                track("quran_play");
                playAudioAyah(surah.ayahs[Math.max(audioIndex, 0)]);
              }
            }}
            aria-label={isPlayingAudio ? t("pause") : t("listenRecitation")}
            title={isPlayingAudio ? t("pause") : t("listenRecitation")}
            className="size-11 rounded-rp-full"
          >
            {isPlayingAudio ? <Pause className="size-6" aria-hidden /> : <Play className="size-6" aria-hidden />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            disabled={audioIndex >= surah.ayahs.length - 1}
            onClick={() => playAudioAyah(surah.ayahs[audioIndex + 1])}
            aria-label={t("nextAyah")}
            title={t("nextAyah")}
            className="size-11"
          >
            <SkipForward className="size-6" aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setSettingsOpen(true)}
            aria-label={t("audioSettings")}
            title={t("audioSettings")}
            className="relative size-11"
          >
            <SlidersHorizontal className="size-6" aria-hidden />
            {repeat !== 1 || sleep !== 0 || speed !== 1 ? <span aria-hidden className="absolute end-1.5 top-1.5 size-2 rounded-full bg-rp-gold" /> : null}
          </Button>
        </div>
      </div>

      <ReaderSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        settings={{ arabicSize, speed, repeat, sleep, transliteration: transliteration === "1", words: words === "1" }}
        onChange={(patch) => {
          if (patch.arabicSize !== undefined) setArabicSize(patch.arabicSize);
          if (patch.speed !== undefined) setSpeed(patch.speed);
          if (patch.repeat !== undefined) setRepeat(patch.repeat);
          if (patch.sleep !== undefined) setSleep(patch.sleep);
          if (patch.transliteration !== undefined) setTransliteration(patch.transliteration ? "1" : "0");
          if (patch.words !== undefined) setWords(patch.words ? "1" : "0");
        }}
      />
      {featureOn("tafsir") ? <TafsirSheet surah={surahNumber} ayah={tafsirAyah} onClose={() => setTafsirAyah(null)} /> : null}

      {/* Bismillah (for all surahs except At-Tawba #9) */}
      {surahNumber !== 9 && surahNumber !== 1 && (
        <div className="text-center py-4">
          <p className="font-quran text-[28px] leading-[56px] text-primary" dir="rtl" lang="ar">
            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
          </p>
          <p className="text-sm text-muted-foreground mt-1">{t("bismillah")}</p>
        </div>
      )}

      {/* Ayahs */}
      <div className="space-y-3">
        {surah.ayahs.map((ayah) => {
          const isActive = audioAyah === ayah.ayahNo;

          return (
            <Card
              key={ayah.ayahNo}
              id={`ayah-${ayah.ayahNo}`}
              ref={(el) => {
                if (el) ayahRefs.current.set(ayah.ayahNo, el);
              }}
              className={cn(
                "gap-0 py-3 transition-all duration-300",
                isActive && "ring-2 ring-primary bg-accent/50",
              )}
            >
              <CardHeader className="pb-0">
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" className="text-xs">
                    {formatLocalizedNumber(ayah.ayahNo, locale)}
                  </Badge>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      onClick={() => toggleBookmark({ surah: surahNumber, ayah: ayah.ayahNo })}
                      aria-label={t("bookmarkAyah", { n: formatLocalizedNumber(ayah.ayahNo, locale) })}
                      aria-pressed={bookmarked.has(ayah.ayahNo)}
                    >
                      <Bookmark className={cn("size-4", bookmarked.has(ayah.ayahNo) && "fill-current text-primary")} aria-hidden />
                    </Button>
                    {/* Play audio for this ayah */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      onClick={() => toggleAyahPlayback(ayah)}
                      aria-label={t("playAyah")}
                    >
                      {audioAyah === ayah.ayahNo && isPlayingAudio ? (
                        <Pause className="h-3.5 w-3.5 text-primary" />
                      ) : audioAyah === ayah.ayahNo && isAudioPaused ? (
                        <Play className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={t("ayahActions", { n: formatLocalizedNumber(ayah.ayahNo, locale) })}>
                          <EllipsisVertical className="size-4" aria-hidden />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem className="min-h-11" onSelect={() => void copy(ayahText(ayah))}>
                          <Copy aria-hidden />
                          {t("copyAyah")}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="min-h-11" onSelect={() => void share(ayahText(ayah))}>
                          <Share2 aria-hidden />
                          {t("shareAyah")}
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild className="min-h-11">
                          <a href={quranUrl(`${surahNumber}:${ayah.ayahNo}`, locale) ?? undefined} target="_blank" rel="noopener noreferrer">
                            <ExternalLink aria-hidden />
                            {t("openSource")}
                          </a>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {/*
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      disabled
                      aria-label={t("speakAyah")}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </Button>
                    */}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Arabic text */}
                <p
                  className="font-quran text-right [overflow-wrap:anywhere]"
                  style={{ fontSize: arabicSize, lineHeight: 2 }}
                  dir="rtl"
                  lang="ar"
                >
                  {ayah.textArabic}
                </p>
                {showTransliteration && ayahWords.data?.[ayah.ayahNo] ? (
                  <p lang="ar-Latn" className="rp-reading-small text-rp-muted [overflow-wrap:anywhere]">
                    {ayahWords.data[ayah.ayahNo].map((w) => w.sound).join(" ")}
                  </p>
                ) : null}
                {showWords && ayahWords.data?.[ayah.ayahNo] ? <AyahWords words={ayahWords.data[ayah.ayahNo]} /> : null}

                {/* Translations: the UI language only, or first when both are on (#31). */}
                {translationsFor(ayah, showBengaliName, bothTranslations).map(([lang, text], i) =>
                  text ? (
                    <Fragment key={lang}>
                      <Separator />
                      <p lang={lang} className={cn("[overflow-wrap:anywhere]", i === 0 ? "rp-reading text-rp-ink" : "rp-reading-small text-rp-muted")}>
                        {text}
                      </p>
                    </Fragment>
                  ) : null,
                )}
                {featureOn("tafsir") ? (
                  <Button
                    variant="ghost"
                    className="-ms-3 min-h-11 text-rp-accent"
                    onClick={() => setTafsirAyah(ayah.ayahNo)}
                    aria-label={t("tafsirOf", { n: formatLocalizedNumber(ayah.ayahNo, locale) })}
                  >
                    <BookOpen className="size-4" aria-hidden />
                    {t("tafsir")}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-6">
        {surahNumber > 1 ? (
          <Button variant="outline" asChild>
            <Link href={`/quran/${surahNumber - 1}`}>
              <ChevronLeft className="h-4 w-4 mr-1" />
              {t("previousSurah")}
            </Link>
          </Button>
        ) : (
          <div />
        )}

        {/* A row of its own on a phone: between the other two it pushed "next" onto a second line. */}
        <Button variant="ghost" asChild className="order-last basis-full regular:order-none regular:basis-auto">
          <Link href="/quran">
            <BookOpen className="h-4 w-4 mr-1.5" />
            {t("allSurahs")}
          </Link>
        </Button>

        {surahNumber < 114 ? (
          <Button variant="outline" asChild>
            <Link href={`/quran/${surahNumber + 1}`}>
              {t("nextSurah")}
              <ChevronRight className="h-4 w-4 ml-1" />
            </Link>
          </Button>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}
