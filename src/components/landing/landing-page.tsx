import { useRef, useState } from "react";
import { usePlaceNameLanguage } from "@/hooks/use-place-name-language";
import { LazyMotion, domAnimation } from "motion/react";
import { ArrowRight, ChevronDown, MapPin } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { buttonVariants } from "@/components/ui/button";
import {
  CodeIcon,
  GlobeIcon,
  HeartIcon,
  SalahTimeIcon,
} from "@/components/icons/islamic-icons";
import { BentoCard, BentoGrid } from "@/components/ui/bento-grid";
import { ScrollProgress } from "@/components/ui/scroll-progress";
import { scrollBehavior } from "@/lib/smooth-scroll";
import { ArchLines, FeatureTour } from "./feature-tour";
import { CompareTable } from "./compare-table";
import { IconTile } from "./icon-tile";
import { HeroShowcase } from "./hero-art";
import { MarketingShell, marketingSection, useStartHref } from "./marketing-shell";
import { heroLabel, heroLines, heroResult } from "@/components/prayer/prayer-hero";
import { SehriIftarPair } from "@/components/prayer/sehri-iftar-pair";
import { formatPrayerClock, formatRemaining } from "@/components/prayer/use-prayer-phase";
import { LocationSheet } from "@/components/onboarding/location-sheet";
import { useAuth } from "@/components/providers/auth-provider";
import { useDistrictLabel } from "@/components/layout/app-header";
import { useLiveTimes } from "@/components/today/use-live-times";
import { MoonNotice } from "@/components/shared/moon-notice";
import { moonToday } from "@/lib/moon";
import { districtOf, hijriLabelOf } from "@/components/today/home-overview";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useStoredLocation } from "@/hooks/use-stored-location";
import { getPrayerPhase, todayISOInZone, type PhaseTimings } from "@/lib/prayer-phase";
import { cn } from "@/lib/utils";
import { DEFAULT_DISTRICT_ID, districtById, districtName } from "@/lib/districts";
import { SUPPORT_CONFIG } from "@/config/support";

/** Section heading: title and optional subtitle, centred. */
function SectionHead({ id, title, sub }: { id: string; title: string; sub?: string }) {
  return (
    <div className="mx-auto mb-10 flex max-w-[720px] flex-col gap-2 text-center regular:mb-14">
      <h2 id={id} className="rp-h1 text-rp-ink">
        {title}
      </h2>
      {sub ? <p className="rp-body text-rp-muted">{sub}</p> : null}
    </div>
  );
}

/** Next prayer row under the Sehri/Iftar pair: label, the prayer, its time and the countdown. */
function NextPrayerRow({ timings, timeZone, now }: { timings: PhaseTimings; timeZone: string; now: Date }) {
  const t = useTranslations("prayer");
  const tSalah = useTranslations("salah");
  const locale = useLocale();
  const [clockFormat] = useClockFormat();
  const r = heroResult(getPrayerPhase(now, timings), timings, now, false);
  const { eyebrow, title } = heroLines(heroLabel(r, timings, t, tSalah, false), r, t, tSalah);
  return (
    <div className="flex min-h-[76px] flex-wrap items-center gap-x-4 gap-y-1 rounded-rp-lg bg-rp-surface px-4 py-3">
      <IconTile Icon={SalahTimeIcon} />
      <div className="min-w-20 flex-1">
        <p className="rp-small text-rp-muted">{eyebrow}</p>
        <p className="rp-headline text-rp-ink">{title}</p>
      </div>
      <div className="ms-auto text-end" suppressHydrationWarning>
        <p className="rp-h2 whitespace-nowrap tabular-nums text-rp-ink">{formatPrayerClock(r.next.at, timeZone, locale, clockFormat)}</p>
        <p className="rp-small text-rp-accent">{formatRemaining(r.remainingMs, locale)}</p>
      </div>
    </div>
  );
}

/**
 * The web homepage (Figma page 11, "Homepage v2", founder approved): hero with today's live times and other
 * real screens in a phone over the vector arch art, then the five features told by one phone (FeatureTour), a
 * 30-second screen recording, a comparison with other apps, trust and install, support and the footer. Every time is live from /api/timings.
 */
export { useFooterYear } from "./marketing-shell";

export function LandingPage({
  serverYear = new Date().getFullYear(),
  initialNow,
}: {
  serverYear?: number;
  initialNow?: Date;
  /** Dhaka's times from the server render (null on client navigation or when the source failed). */
}) {
  const t = useTranslations("landing");
  const tHome = useTranslations("home");
  const tPrayer = useTranslations("prayer");
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "bn";
  const { user } = useAuth();
  const tAuth = useTranslations("auth");
  const tMarketing = useTranslations("marketing");
  const startHref = useStartHref();
  const features = useRef<HTMLElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { home, phaseTimings, timeZone, now } = useLiveTimes(initialNow);
  const chosen = useDistrictLabel();
  const timings = home.timings;
  // The chosen district, else Dhaka (the times' fallback) in the UI language; a device position outside the
  // districts takes the API's label.
  const stored = useStoredLocation();
  const place =
    chosen ??
    (stored && timings ? districtOf(timings.location) : districtName(districtById(DEFAULT_DISTRICT_ID)!, locale));
  const tMoon = useTranslations("moon");
  const todayISO = todayISOInZone(now, timeZone);
  const hijriDate = timings ? hijriLabelOf(timings, locale, (v) => tHome("hijri", v)) : undefined;
  const hijri = hijriDate && timings?.moon && moonToday(timings.moon, todayISO).expected ? tMoon("expectedDate", { date: hijriDate }) : hijriDate;
  const fresh = !home.cached && timings?.source;
  const weekday = (() => {
    try {
      return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD-u-nu-beng" : "en-GB", { weekday: "long", timeZone }).format(now);
    } catch {
      return "";
    }
  })();
  const dateLine = [weekday, hijri, place].filter(Boolean).join(" · ");
  const repo = SUPPORT_CONFIG.repoUrl;
  const section = marketingSection;
  usePlaceNameLanguage();

  return (
    <LazyMotion features={domAnimation} strict>
    <ScrollProgress />
    <MarketingShell serverYear={serverYear}>
        {/* 01 Hero */}
        <section
          aria-labelledby="hero-title"
          className="mx-auto grid w-full max-w-[1296px] grid-cols-[minmax(0,1fr)] gap-10 px-4 pt-8 pb-16 medium:px-6 regular:grid-cols-[minmax(0,1fr)_minmax(0,560px)] regular:items-center regular:gap-12 regular:px-12 regular:pt-16 regular:pb-24"
        >
          <div className="flex flex-col gap-4">
            <p className="rp-callout text-rp-accent" data-testid="landing-date" suppressHydrationWarning>
              {dateLine}
            </p>
            <h1 id="hero-title" className="rp-h1 text-rp-ink medium:rp-display-l">
              {t("heroTitle")}
            </h1>
            <p className="rp-body max-w-[640px] text-rp-muted regular:rp-greeting regular:font-normal">{t("heroSubtitle")}</p>
            <div className="mt-2 flex flex-col gap-3 medium:flex-row medium:gap-4">
              {user ? (
                <Link href={startHref} className={cn(buttonVariants({ size: "lg" }), "w-full medium:w-auto")}>
                  {tMarketing("openApp")}
                </Link>
              ) : (
                <>
                  <Link href="/sign-up" className={cn(buttonVariants({ size: "lg" }), "w-full medium:w-auto")} data-testid="landing-sign-up">
                    {tAuth("signup")}
                  </Link>
                  <Link href="/sign-in" className={cn(buttonVariants({ variant: "soft", size: "lg" }), "w-full medium:w-auto")} data-testid="landing-sign-in">
                    {tAuth("login")}
                  </Link>
                </>
              )}
            </div>

            <MoonNotice moon={timings?.moon} todayISO={todayISO} className="mt-4" />

            {/* Today's real times. */}
            <section aria-labelledby="landing-today" data-testid="landing-sample" className="mt-4 flex flex-col gap-2">
              <h2 id="landing-today" className="rp-headline text-rp-ink">
                {/* The place opens the location sheet: the device's position, or a search. */}
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className="-mx-2 inline-flex min-h-11 items-center gap-2 rounded-rp-input px-2 text-start hover:text-rp-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus"
                >
                  <MapPin size={20} aria-hidden="true" className="shrink-0 text-rp-accent" />
                  {t("todayIn", { place })}
                  <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-rp-accent" />
                </button>
              </h2>
              {timings && phaseTimings ? (
                <>
                  <SehriIftarPair timings={phaseTimings} timeZone={timeZone} />
                  <NextPrayerRow timings={phaseTimings} timeZone={timeZone} now={now} />
                </>
              ) : (
                <div role="status" className="flex h-[166px] items-end rounded-rp-lg bg-rp-surface p-6 text-rp-muted motion-safe:animate-pulse">
                  <span className="rp-small">{home.status === "error" ? t("timesUnavailable") : t("timesLoading")}</span>
                </div>
              )}
              {/* Only when the times are saved ones not confirmed yet; the sources themselves are in the footer. */}
              {timings && !fresh ? (
                <p className="rp-small text-rp-muted" data-testid="landing-sample-source">
                  {tPrayer("sampleSource", { source: tHome("sourceUnverified") })}
                </p>
              ) : null}
            </section>
          </div>

          <HeroShowcase alt={t("heroArtLabel")} className="mx-auto w-full max-w-[560px]" />

          {/* The hero fills a laptop's window: say that there is more, and go there. */}
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              features.current?.scrollIntoView({ behavior: scrollBehavior() });
              features.current?.focus({ preventScroll: true });
            }}
            className="rp-callout inline-flex min-h-11 items-center gap-2 justify-self-center rounded-rp-full px-4 font-semibold text-rp-accent hover:bg-rp-accent-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus regular:col-span-2"
          >
            {t("featTitle")}
            <ChevronDown size={20} aria-hidden="true" />
          </a>
        </section>

        {/* 02 Feature demos */}
        <section id="features" ref={features} tabIndex={-1} aria-labelledby="features-title" className={cn(section, "scroll-mt-16 pt-8 focus:outline-none regular:pt-8")}>
          <SectionHead id="features-title" title={t("featTitle")} sub={t("featSub")} />
          <FeatureTour />
        </section>

        {/* 03 Demo video: a real screen recording, no sound, loaded only when played. */}
        <section aria-labelledby="video-title" className="bg-rp-surface">
          <div className={section}>
            <SectionHead id="video-title" title={t("videoTitle")} />
            <div className="mx-auto max-w-[960px] overflow-hidden rounded-rp-xl border border-rp-rule bg-rp-page shadow-[0_24px_60px_-28px_rgba(16,48,43,0.4)]">
              <div aria-hidden="true" className="flex h-10 items-center gap-2 border-b border-rp-rule px-4">
                <span className="size-3 rounded-rp-full bg-rp-rule" />
                <span className="size-3 rounded-rp-full bg-rp-rule" />
                <span className="size-3 rounded-rp-full bg-rp-rule" />
              </div>
              {(["light", "dark"] as const).map((theme) => (
                <video
                  key={theme}
                  controls
                  muted
                  playsInline
                  preload="none"
                  poster={`/home/demo-${lang}-${theme}.webp`}
                  aria-label={t("videoLabel")}
                  width={1280}
                  height={720}
                  className={cn("aspect-video h-auto w-full bg-rp-page", theme === "light" ? "block dark:hidden" : "hidden dark:block")}
                >
                  <source src={`/home/demo-${lang}-${theme}.mp4`} type="video/mp4" />
                </video>
              ))}
            </div>
          </div>
        </section>

        {/* 04 Beside other apps */}
        <section aria-labelledby="compare-title" className={section}>
          <SectionHead id="compare-title" title={t("cmpTitle")} sub={t("cmpSub")} />
          <CompareTable />
        </section>

        {/* 05 Trust and install. No store badges until the apps are listed. */}
        <section aria-labelledby="trust-title" className={section}>
          <SectionHead id="trust-title" title={t("trustTitle")} />
          <BentoGrid>
            <BentoCard
              className="regular:col-span-2 regular:min-h-[280px]"
              icon={<IconTile Icon={SalahTimeIcon} />}
              name={t("trust2Title")}
              description={t("trust2Body")}
              background={<ArchLines className="absolute -right-10 bottom-0 -z-10 hidden h-[120%] text-rp-accent/30 regular:block" />}
            />
            <BentoCard icon={<IconTile Icon={HeartIcon} />} name={t("trust1Title")} description={t("trust1Body")} />
            <BentoCard icon={<IconTile Icon={CodeIcon} />} name={t("trust3Title")} description={t("trust3Body")} />
            <BentoCard
              id="install"
              className="scroll-mt-24 bg-rp-accent-tint regular:col-span-2 regular:min-h-[280px]"
              icon={<IconTile Icon={GlobeIcon} className="bg-rp-surface" />}
              name={t("installTitle")}
              description={t("webBody")}
            >
              <p className="rp-small text-rp-muted">{t("installOthers")}</p>
              <Link href={startHref} className={cn(buttonVariants(), "mt-2 self-start")}>
                {t("openInBrowser")}
              </Link>
            </BentoCard>
          </BentoGrid>
        </section>

        {/* 06 Support & contribute */}
        <section id="support" aria-labelledby="support-title" className={cn("rp-web-only", section)}>
          <div className="relative flex flex-col gap-6 overflow-hidden rounded-[32px] bg-rp-live p-8 text-rp-on-live regular:flex-row regular:items-center regular:p-12">
            <ArchLines className="pointer-events-none absolute -right-16 bottom-0 hidden h-[110%] text-rp-on-live/50 regular:block" />
            <div className="relative flex flex-1 flex-col gap-4">
              <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-rp-md bg-black/15">
                <HeartIcon size={28} />
              </span>
              <h2 id="support-title" className="rp-h1">
                {t("supportTitle")}
              </h2>
              <p className="rp-body max-w-[720px]">{t("supportBody")}</p>
            </div>
            <div className="relative flex flex-col gap-3 medium:flex-row medium:items-center regular:me-24">
              <Link href="/support" className={cn(buttonVariants({ variant: "soft", size: "lg" }), "bg-rp-page text-rp-accent hover:bg-rp-page/90")}>
                {t("supportCta")}
              </Link>
              <a
                href={repo}
                rel="noopener noreferrer"
                target="_blank"
                className="rp-button inline-flex min-h-11 items-center gap-2 rounded-rp-input px-3 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {t("viewSource")}
                <ArrowRight size={20} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      <LocationSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </MarketingShell>
    </LazyMotion>
  );
}
