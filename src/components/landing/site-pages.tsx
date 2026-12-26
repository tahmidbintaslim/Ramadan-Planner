import type { ComponentType, ReactNode } from "react";
import { ArrowRight, CalendarClock, Languages } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { buttonVariants } from "@/components/ui/button";
import { BellIcon, CodeIcon, HeartIcon, TasbihIcon, AlertIcon, type IconProps } from "@/components/icons/islamic-icons";
import { SUPPORT_CONFIG, mailtoHref } from "@/config/support";
import { cn } from "@/lib/utils";
import { CookieChoice } from "./cookie-consent";
import { IconTile, Ticks } from "./landing-page";
import { MarketingShell, marketingSection, useStartHref } from "./marketing-shell";

type Icon = ComponentType<IconProps> | ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

/** The page's opening: Large Title and one line, centred. */
function PageIntro({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-3 px-4 pt-12 text-center medium:px-6 regular:pt-20">
      <h1 className="rp-h1 text-rp-ink medium:rp-display-l">{title}</h1>
      <p className="rp-body text-rp-muted regular:rp-greeting regular:font-normal">{sub}</p>
    </div>
  );
}

function Card({ Icon, title, body, children }: { Icon: Icon; title: string; body: string; children?: ReactNode }) {
  return (
    <li className="rp-reveal flex flex-col gap-3 rounded-rp-xl bg-rp-surface p-6">
      <IconTile Icon={Icon} />
      <h2 className="rp-headline text-rp-ink">{title}</h2>
      <p className="rp-body text-rp-muted">{body}</p>
      {children}
    </li>
  );
}

/** The closing band every site page ends with: one line and the start button. */
function StartBand() {
  const t = useTranslations("landing");
  const tM = useTranslations("marketing");
  const startHref = useStartHref();
  return (
    <section aria-labelledby="start-title" className={marketingSection}>
      <div className="rp-reveal flex flex-col items-start gap-4 rounded-[32px] bg-rp-live p-8 text-rp-on-live regular:flex-row regular:items-center regular:justify-between regular:p-12">
        <div className="flex flex-col gap-2">
          <h2 id="start-title" className="rp-h1">
            {tM("ctaTitle")}
          </h2>
          <p className="rp-body">{tM("ctaBody")}</p>
        </div>
        <Link href={startHref} className={cn(buttonVariants({ variant: "soft", size: "lg" }), "bg-rp-page text-rp-accent hover:bg-rp-page/90")}>
          {t("getStarted")}
        </Link>
      </div>
    </section>
  );
}

const external = { rel: "noopener noreferrer", target: "_blank" } as const;
const textLink = "rp-button mt-auto inline-flex min-h-11 max-w-full wrap-anywhere items-center gap-2 self-start text-rp-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rp-focus";

/**
 * /features: everything the app does, in four groups (the homepage already shows the five feature demos, so this
 * page does not repeat them). The wording follows the store listing (docs/store-listing.md).
 */
const FEATURE_GROUPS = [
  { key: "Times", Icon: CalendarClock, items: 4 },
  { key: "Worship", Icon: TasbihIcon, items: 4 },
  { key: "Reminders", Icon: BellIcon, items: 3 },
  { key: "Privacy", Icon: Languages, items: 4 },
] as const;

export function FeaturesPage({ serverYear }: { serverYear: number }) {
  const tM = useTranslations("marketing");
  return (
    <MarketingShell serverYear={serverYear}>
      <PageIntro title={tM("featuresTitle")} sub={tM("featuresSub")} />
      <section aria-label={tM("navFeatures")} className={marketingSection}>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 medium:grid-cols-2 regular:gap-6">
          {FEATURE_GROUPS.map(({ key, Icon, items }) => (
            <li key={key} data-testid="feature-group" className="rp-reveal flex flex-col gap-4 rounded-rp-xl bg-rp-surface p-6">
              <IconTile Icon={Icon} />
              <h2 className="rp-headline text-rp-ink">{tM(`feat${key}Title`)}</h2>
              <Ticks items={Array.from({ length: items }, (_, i) => tM(`feat${key}${i + 1}`))} />
            </li>
          ))}
        </ul>
      </section>
      <StartBand />
    </MarketingShell>
  );
}

/** /pricing: the app is free; one plan with everything, the optional ways to help, and three questions. */
export function PricingPage({ serverYear }: { serverYear: number }) {
  const t = useTranslations("landing");
  const tM = useTranslations("marketing");
  const startHref = useStartHref();
  return (
    <MarketingShell serverYear={serverYear}>
      <PageIntro title={tM("pricingTitle")} sub={tM("pricingSub")} />
      <section aria-label={tM("navPricing")} className={cn(marketingSection, "grid grid-cols-[minmax(0,1fr)] gap-6 regular:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
        <div className="rp-reveal flex flex-col gap-6 rounded-[32px] border-2 border-rp-accent bg-rp-surface p-8 regular:p-10">
          <div className="flex flex-col gap-1">
            <h2 className="rp-headline text-rp-accent">{tM("planName")}</h2>
            <p className="flex items-baseline gap-3">
              <span className="rp-display-l text-rp-ink">{tM("planPrice")}</span>
              <span className="rp-body text-rp-muted">{tM("planPeriod")}</span>
            </p>
          </div>
          <Ticks items={[tM("plan1"), tM("plan2"), tM("plan3"), tM("plan4"), tM("plan5"), tM("plan6")]} />
          <Link href={startHref} className={cn(buttonVariants({ size: "lg" }), "self-start")}>
            {t("getStarted")}
          </Link>
          <p className="rp-small text-rp-muted">{[t("tickFree"), t("tickNoAds"), t("tickNoSignup")].join(" · ")}</p>
        </div>
        <div className="rp-web-only rp-reveal flex flex-col gap-3 rounded-[32px] bg-rp-gold-tint p-8 regular:p-10">
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-rp-input bg-rp-surface text-rp-gold-text">
            <HeartIcon size={24} />
          </span>
          <h2 className="rp-h2 text-rp-ink">{tM("supportCardTitle")}</h2>
          <p className="rp-body text-rp-ink">{tM("supportCardBody")}</p>
          <Link href="/support" className={textLink}>
            {tM("supportCardCta")}
            <ArrowRight size={20} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <section aria-labelledby="faq-title" className="bg-rp-surface">
        <div className={cn(marketingSection, "max-w-[860px]")}>
          <h2 id="faq-title" className="rp-h1 mb-6 text-rp-ink">
            {tM("faqTitle")}
          </h2>
          <dl className="flex flex-col">
            {([1, 2, 3] as const).map((n) => (
              <div key={n} className="rp-reveal flex flex-col gap-1 border-t border-rp-rule py-5">
                <dt className="rp-headline text-rp-ink">{tM(`faq${n}Q`)}</dt>
                <dd className="rp-body text-rp-muted">{tM(`faq${n}A`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <StartBand />
    </MarketingShell>
  );
}

/** /contact: where to report a problem, suggest something or write (by email when an address is set, else on GitHub). */
export function ContactPage({ serverYear }: { serverYear: number }) {
  const tM = useTranslations("marketing");
  const repo = SUPPORT_CONFIG.repoUrl;
  const mail = mailtoHref(SUPPORT_CONFIG.contactEmail, tM("mailSubject"));
  return (
    <MarketingShell serverYear={serverYear}>
      <PageIntro title={tM("contactTitle")} sub={tM("contactSub")} />
      <section aria-label={tM("navContact")} className={marketingSection}>
        <ul className="mx-auto grid max-w-[960px] grid-cols-[minmax(0,1fr)] gap-4 medium:grid-cols-2 regular:gap-6">
          <Card Icon={AlertIcon} title={tM("issueTitle")} body={tM("issueBody")}>
            {mail ? (
              <a href={mail} className={textLink}>
                {SUPPORT_CONFIG.contactEmail}
              </a>
            ) : (
              <a href={`${repo}/issues/new`} {...external} className={textLink}>
                {tM("issueCta")}
                <ArrowRight size={20} aria-hidden="true" />
              </a>
            )}
          </Card>
          <Card Icon={CodeIcon} title={tM("ideaTitle")} body={tM("ideaBody")}>
            <a href={repo} {...external} className={textLink}>
              {tM("ideaCta")}
              <ArrowRight size={20} aria-hidden="true" />
            </a>
          </Card>
          <Card Icon={HeartIcon} title={tM("helpTitle")} body={tM("helpBody")}>
            <Link href="/support" className={textLink}>
              {tM("helpCta")}
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </Card>
        </ul>
      </section>
    </MarketingShell>
  );
}

/** "24 December 2026" / "২৪ ডিসেম্বর, ২০২৬" for a YYYY-MM-DD date. */
const longDate = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "bn-BD", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );

// The policy text is in messages (privacy.*). Change PRIVACY_UPDATED whenever it changes.
const PRIVACY_UPDATED = "2026-12-25";
const PRIVACY_SECTIONS = ["guest", "account", "location", "usage", "recordings", "errors", "assistants", "processors", "rights", "contact"] as const;

/** /privacy (#52): what is stored, where, and how to download or delete it. Linked from Settings and the footer. */
export function PrivacyPage({ serverYear }: { serverYear: number }) {
  const t = useTranslations("privacy");
  const locale = useLocale();
  const email = SUPPORT_CONFIG.contactEmail ?? "";
  const deletionMail = mailtoHref(email, t("accountDeletionSubject"));
  return (
    <MarketingShell serverYear={serverYear}>
      <PageIntro title={t("title")} sub={t("intro")} />
      <section aria-label={t("title")} className={marketingSection}>
        <div className="mx-auto flex max-w-[640px] flex-col gap-8">
          <section
            id="account-deletion"
            aria-labelledby="account-deletion-heading"
            className="flex scroll-mt-24 flex-col gap-2"
          >
            <h2 id="account-deletion-heading" className="rp-headline text-rp-ink">{t("accountDeletionTitle")}</h2>
            <p className="rp-body text-rp-muted">{t("accountDeletionInApp")}</p>
            {deletionMail && (
              <>
                <p className="rp-body text-rp-muted">{t("accountDeletionSignedOut")}</p>
                <p className="rp-body text-rp-muted">
                  <a href={deletionMail} className={textLink}>{email}</a>
                </p>
                <p className="rp-body text-rp-muted">{t("accountDeletionSafety")}</p>
              </>
            )}
          </section>
          {PRIVACY_SECTIONS.map((key) => (
            <div key={key} id={key} className="flex scroll-mt-24 flex-col gap-2">
              <h2 className="rp-headline text-rp-ink">{t(`${key}Title`)}</h2>
              <p className="rp-body text-rp-muted">
                {key === "contact" ? (
                  <>
                    {t("contactBody", { email: "" })}
                    <a href={`mailto:${email}`} className="text-rp-accent underline-offset-4 hover:underline">
                      {email}
                    </a>
                  </>
                ) : (
                  t(`${key}Body`)
                )}
              </p>
              {key === "recordings" && (
                <>
                  <a href="https://privacy.microsoft.com/privacystatement" {...external} className={textLink}>
                    {t("recordingsPolicy")}
                  </a>
                  <CookieChoice />
                </>
              )}
            </div>
          ))}
          <p className="rp-small text-rp-muted">{t("updated", { date: longDate(PRIVACY_UPDATED, locale) })}</p>
        </div>
      </section>
    </MarketingShell>
  );
}

// The text is in messages (terms.*). Change TERMS_UPDATED whenever it changes.
const TERMS_UPDATED = "2026-12-24";
const TERMS_SECTIONS = ["times", "religious", "account", "use", "content", "donations", "liability", "changes"] as const;

/** /terms: the rules for using the site and apps. Linked from the footer. */
export function TermsPage({ serverYear }: { serverYear: number }) {
  const t = useTranslations("terms");
  const locale = useLocale();
  const email = SUPPORT_CONFIG.contactEmail ?? "";
  return (
    <MarketingShell serverYear={serverYear}>
      <PageIntro title={t("title")} sub={t("intro")} />
      <section aria-label={t("title")} className={marketingSection}>
        <div className="mx-auto flex max-w-[640px] flex-col gap-8">
          {TERMS_SECTIONS.map((key) => (
            <div key={key} className="flex flex-col gap-2">
              <h2 className="rp-headline text-rp-ink">{t(`${key}Title`)}</h2>
              <p className="rp-body text-rp-muted">{t(`${key}Body`)}</p>
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <h2 className="rp-headline text-rp-ink">{t("contactTitle")}</h2>
            <a href={`mailto:${email}`} className={textLink}>{email}</a>
          </div>
          <p className="rp-small text-rp-muted">{t("updated", { date: longDate(TERMS_UPDATED, locale) })}</p>
        </div>
      </section>
    </MarketingShell>
  );
}
