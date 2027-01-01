"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Mail, Star, X } from "lucide-react";
import { useLocale, useTranslations } from "@/i18n/use-intl";
import { Link } from "@/components/shared/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertIcon,
  BookIcon,
  ChevronRightIcon,
  ClockIcon,
  CodeIcon,
  GlobeIcon,
  HeartIcon,
  ICON_STROKE_WIDTH,
  MosqueIcon,
  ShareIcon,
} from "@/components/icons/islamic-icons";
import { formatLocalizedNumber } from "@/lib/locale-number";
import {
  COST_KEYS,
  DEFAULT_AMOUNT,
  MAX_AMOUNT,
  MIN_AMOUNT,
  PRESET_AMOUNTS,
  SUPPORT_CONFIG,
  configuredWallets,
  mailtoHref,
  parseAmount,
  safeHttpUrl,
  type SupportConfig,
} from "@/config/support";
import { CardDonation } from "./card-donation";
import { PaymentSheet, type Frequency } from "./payment-sheet";
import { TransparencyCard } from "./transparency-card";

type Selection = number | "other";

/** Ways to help on GitHub; `path` is added to the repository URL. */
const GITHUB_ROWS = [
  { key: "star", Icon: Star, path: "" },
  { key: "code", Icon: CodeIcon, path: "#contributing" },
  { key: "translate", Icon: GlobeIcon, path: "/issues/new?title=%5BTranslation%5D%3A%20" },
  { key: "docs", Icon: BookIcon, path: "/tree/main/docs" },
  { key: "bug", Icon: AlertIcon, path: "/issues/new?template=bug_report.yml" },
] as const;

const rowClass =
  "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-rp-accent-tint/60 focus-visible:bg-rp-accent-tint/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring";

function ContributeRow({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <>
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rp-accent-tint text-rp-accent">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="rp-row block text-rp-ink">{title}</span>
        <span className="rp-caption block text-rp-muted">{description}</span>
      </span>
      <ChevronRightIcon size={20} aria-hidden="true" className="shrink-0 text-rp-muted" />
    </>
  );
}

export type DonationResult = "success" | "cancel";

/** Gentle, dismissible note after returning from Stripe Checkout. Shown only on /support, never as a pop-up. */
function DonationBanner({ result, monthly, onClose }: { result: DonationResult; monthly: boolean; onClose: () => void }) {
  const t = useTranslations("supportPage.banner");
  const success = result === "success";
  return (
    <div
      role="status"
      data-testid={success ? "donation-success" : "donation-cancel"}
      className={
        success
          ? "flex items-start gap-3 rounded-rp-md border border-rp-rule bg-rp-accent-tint p-4"
          : "flex items-start gap-3 rounded-rp-md border border-rp-rule bg-rp-surface p-4"
      }
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="rp-row text-rp-ink">{success ? t("successTitle") : t("cancelTitle")}</p>
        <p className="rp-small text-rp-ink">{success ? t("successText") : t("cancelText")}</p>
        {success && monthly ? <p className="rp-small text-rp-muted">{t("successMonthly")}</p> : null}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("close")}
        className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-full text-rp-muted outline-none hover:bg-rp-accent-tint focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

export function SupportPage({
  config = SUPPORT_CONFIG,
  donationResult,
  donationMonthly = false,
}: {
  config?: SupportConfig;
  /** From ?donation=success|cancel on the Stripe return URL. */
  donationResult?: DonationResult;
  donationMonthly?: boolean;
}) {
  const t = useTranslations("supportPage");
  const locale = useLocale();
  const num = (n: number, opts?: Intl.NumberFormatOptions) => formatLocalizedNumber(n, locale, opts);

  const [selection, setSelection] = useState<Selection>(DEFAULT_AMOUNT);
  const [custom, setCustom] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("once");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bannerOpen, setBannerOpen] = useState(true);

  const wallets = configuredWallets(config);
  const stripeEnabled = config.stripeEnabled;
  const cardUrl = stripeEnabled ? null : safeHttpUrl(config.cardUrl);
  const ledgerUrl = safeHttpUrl(config.ledgerUrl);
  const repoUrl = safeHttpUrl(config.repoUrl);
  const feedbackHref = mailtoHref(config.contactEmail, t("feedbackSubject"));
  const mosqueHref = mailtoHref(config.contactEmail, t("mosqueSubject"));

  const parsed = selection === "other" ? parseAmount(custom) : ({ ok: true, amount: selection } as const);
  const amount = parsed.ok ? parsed.amount : null;
  const showError = selection === "other" && custom.trim() !== "" && !parsed.ok;
  const errorText = !parsed.ok
    ? {
        empty: t("errEmpty"),
        invalid: t("errInvalid"),
        min: t("errMin", { min: num(MIN_AMOUNT) }),
        max: t("errMax", { max: num(MAX_AMOUNT, { useGrouping: true }) }),
      }[parsed.reason]
    : "";

  const walletsReady = wallets.length > 0;
  // Figma D13: nothing to give through yet -> no form, no mention of money and no ledger of placeholders (#51).
  const canGive = stripeEnabled || walletsReady || cardUrl !== null;
  const hasLedger = COST_KEYS.some((key) => config.costs[key] !== null) || ledgerUrl !== null;
  const walletLabel =
    amount === null
      ? t("walletButtonNoAmount")
      : t("walletButton", { amount: num(amount, { useGrouping: true }) });

  async function share() {
    const url = `${window.location.origin}/`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: t("title"), text: t("shareText"), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(t("linkCopied"));
    } catch (e) {
      // Closing the share sheet is not an error.
      if (e instanceof DOMException && e.name === "AbortError") return;
      toast.error(t("shareError"));
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <h1 className="rp-h1 text-rp-ink">{t("title")}</h1>

      {donationResult && bannerOpen ? (
        <DonationBanner result={donationResult} monthly={donationMonthly} onClose={() => setBannerOpen(false)} />
      ) : null}

      <Card
        data-testid="support-intro"
        className="flex-row items-center gap-4 bg-linear-to-br from-rp-gold-tint to-rp-page px-5"
      >
        <HeartIcon size={56} className="shrink-0 text-rp-gold-text" />
        <div className="min-w-0 space-y-1">
          <h2 className="rp-h2 text-rp-ink">{t("introTitle")}</h2>
          <p className="rp-small text-rp-ink">{t("introText")}</p>
          <p className="rp-small text-rp-ink">{t("optionalNote")}</p>
        </div>
      </Card>

      {hasLedger ? (
        <Card className="gap-0 overflow-hidden py-0" data-testid="cost-ledger">
          <h2 className="rp-h2 px-4 pb-1 pt-4 text-rp-ink">{t("ledgerTitle")}</h2>
          <ul className="divide-y divide-rp-rule">
            {COST_KEYS.map((key) => (
              <li key={key} className="flex min-h-14 items-center justify-between gap-3 px-4">
                <span className="rp-row text-rp-ink">{t(`cost.${key}`)}</span>
                <span className="rp-row shrink-0 tabular-nums text-rp-muted" data-testid={`cost-${key}`}>
                  {config.costs[key] ?? t("costPending")}
                </span>
              </li>
            ))}
            {ledgerUrl ? (
              <li>
                <a href={ledgerUrl} target="_blank" rel="noopener noreferrer" className={rowClass} data-testid="ledger-link">
                  <span className="rp-row min-w-0 flex-1 text-rp-accent">{t("receipts")}</span>
                  <span className="sr-only">({t("opensNewTab")})</span>
                  <ChevronRightIcon size={20} aria-hidden="true" className="shrink-0 text-rp-muted" />
                </a>
              </li>
            ) : null}
          </ul>
        </Card>
      ) : null}

      {stripeEnabled ? <TransparencyCard /> : null}

      {walletsReady ? (
        <Card className="px-5" data-testid="give-card">
          <h2 className="rp-h2 text-rp-ink">{t("giveTitle")}</h2>

          <div className="space-y-2">
            <p id="amount-label" className="rp-caption text-rp-muted">
              {t("amountLabel")}
            </p>
            <div role="group" aria-labelledby="amount-label" className="flex flex-wrap gap-2">
              {PRESET_AMOUNTS.map((a) => (
                <Chip key={a} selected={selection === a} onClick={() => setSelection(a)} data-amount={a}>
                  ৳{num(a)}
                </Chip>
              ))}
              <Chip selected={selection === "other"} onClick={() => setSelection("other")} data-amount="other">
                {t("amountOther")}
              </Chip>
            </div>
            {selection === "other" ? (
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="custom-amount" className="rp-small text-rp-ink">
                  {t("customLabel")}
                </Label>
                <Input
                  id="custom-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  aria-invalid={showError}
                  aria-describedby="custom-amount-help"
                  className="h-12 rounded-rp-md border-rp-input bg-rp-surface"
                />
                <p
                  id="custom-amount-help"
                  role={showError ? "alert" : undefined}
                  className={showError ? "rp-small text-destructive" : "rp-small text-rp-muted"}
                >
                  {showError
                    ? errorText
                    : t("customHint", { min: num(MIN_AMOUNT), max: num(MAX_AMOUNT, { useGrouping: true }) })}
                </p>
              </div>
            ) : null}
          </div>

          <div className="space-y-2">
            <p id="frequency-label" className="rp-caption text-rp-muted">
              {t("frequencyLabel")}
            </p>
            <div role="group" aria-labelledby="frequency-label" className="flex gap-2">
              <Chip selected={frequency === "once"} onClick={() => setFrequency("once")} data-frequency="once">
                {t("once")}
              </Chip>
              <Chip selected={frequency === "monthly"} onClick={() => setFrequency("monthly")} data-frequency="monthly">
                {t("monthly")}
              </Chip>
            </div>
          </div>

          <Button size="lg" className="w-full" disabled={amount === null} onClick={() => setSheetOpen(true)} data-testid="wallet-button">
            {walletLabel}
          </Button>
        </Card>
      ) : null}

      {stripeEnabled ? <CardDonation /> : null}

      {cardUrl ? (
        <Card className="px-5" data-testid="sponsor-card">
          <div className="space-y-1">
            <h2 className="rp-h2 text-rp-ink">{t("sponsorTitle")}</h2>
            <p className="rp-small text-rp-ink">{t("sponsorText")}</p>
          </div>
          <Button asChild size="lg" className="w-full">
            <a href={cardUrl} target="_blank" rel="noopener noreferrer" data-testid="card-button">
              {t("sponsorButton")}
              <span className="sr-only">({t("opensNewTab")})</span>
            </a>
          </Button>
        </Card>
      ) : null}

      {canGive ? (
        <p className="rp-caption rp-measure px-4 text-rp-muted" data-testid="support-note">
          {t("voluntaryNote")} {config.taxDeductible ? t("taxYes") : t("taxNo")}
        </p>
      ) : null}

      {repoUrl ? (
        <Card className="gap-0 overflow-hidden py-0" data-testid="github-card">
          <h2 className="rp-h2 px-4 pt-4 text-rp-ink">{t("githubTitle")}</h2>
          <p className="rp-caption px-4 pb-2 text-rp-muted">{t("githubNote")}</p>
          <ul className="divide-y divide-rp-rule">
            {GITHUB_ROWS.map(({ key, Icon, path }) => (
              <li key={key}>
                <a href={`${repoUrl.replace(/\/$/, "")}${path}`} target="_blank" rel="noopener noreferrer" className={rowClass} data-testid={`${key}-link`}>
                  <ContributeRow icon={<Icon size={20} />} title={t(key)} description={t(`${key}Desc`)} />
                  <span className="sr-only">({t("opensNewTab")})</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="gap-0 overflow-hidden py-0" data-testid="contribute-card">
        <h2 className="rp-h2 px-4 pb-2 pt-4 text-rp-ink">{t("contributeTitle")}</h2>
        <ul className="divide-y divide-rp-rule">
          {feedbackHref ? (
            <>
              {/* The timetable's own "Wrong time?" link emails the place, date and source with the report. */}
              <li>
                <Link href="/timetable" className={rowClass} data-testid="times-link">
                  <ContributeRow icon={<ClockIcon size={20} />} title={t("times")} description={t("timesDesc")} />
                </Link>
              </li>
              <li>
                <a href={feedbackHref} className={rowClass} data-testid="feedback-link">
                  <ContributeRow icon={<Mail size={20} strokeWidth={ICON_STROKE_WIDTH} />} title={t("feedback")} description={t("feedbackDesc")} />
                </a>
              </li>
            </>
          ) : null}
          {mosqueHref ? (
            <li>
              <Link href={mosqueHref} className={rowClass} data-testid="mosque-link">
                <ContributeRow icon={<MosqueIcon size={20} />} title={t("mosque")} description={t("mosqueDesc")} />
              </Link>
            </li>
          ) : null}
          <li>
            <button type="button" onClick={share} className={rowClass} data-testid="share-button">
              <ContributeRow icon={<ShareIcon size={20} />} title={t("shareFamily")} description={t("shareFamilyDesc")} />
            </button>
          </li>
        </ul>
        <p className="rp-caption border-t border-rp-rule px-4 py-3 text-rp-muted" data-testid="credits">
          {t("creditsIcons")}{" "}
          <a
            href="https://hugeicons.com"
            target="_blank"
            rel="noopener noreferrer"
            className="relative font-semibold text-rp-accent underline underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-3.5"
          >
            Hugeicons
            <span className="sr-only"> ({t("opensNewTab")})</span>
          </a>{" "}
          {t("creditsLicence")}
        </p>
      </Card>

      <PaymentSheet open={sheetOpen} onOpenChange={setSheetOpen} wallets={wallets} amount={amount ?? DEFAULT_AMOUNT} frequency={frequency} />
    </div>
  );
}
