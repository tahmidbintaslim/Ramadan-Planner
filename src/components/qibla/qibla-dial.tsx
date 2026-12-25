import { useTranslations } from "@/i18n/use-intl";
import { KaabaIcon } from "@/components/icons/islamic-icons";
import { cn } from "@/lib/utils";

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const CARDINALS = [
  ["n", 0],
  ["e", 90],
  ["s", 180],
  ["w", 270],
] as const;

/**
 * The compass card. Without a `heading` it is fixed with north up; with one it turns so that the top of the dial is
 * where the phone points, and the Kaaba reaches the notch when the phone faces it. Drawn in currentColor: the card
 * around it changes colour when `facing`. `bearing` null: the empty dial, while the place is not known yet.
 */
export function QiblaDial({ bearing, heading = null, facing = false, label }: { bearing: number | null; heading?: number | null; facing?: boolean; label?: string }) {
  const t = useTranslations("qibla");
  const turn = -(heading ?? 0);
  return (
    <svg
      viewBox="0 -20 320 340"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="mx-auto block h-auto w-full max-w-[340px]"
      data-testid="qibla-dial"
      data-heading={heading === null ? undefined : Math.round(heading)}
    >
      {heading !== null ? <path d="M160 4 L149 -16 Q160 -11 171 -16 Z" fill="currentColor" /> : null}
      <circle cx="160" cy="160" r="130" fill="none" strokeWidth={facing ? 5 : 1.5} className={facing ? "stroke-current" : "stroke-rp-input"} />
      <g transform={`rotate(${turn} 160 160)`}>
        {TICKS.map((deg) => {
          const major = deg % 30 === 0;
          return (
            <line
              key={deg}
              x1="160"
              x2="160"
              y1="37"
              y2={major ? 50 : 44}
              strokeWidth={major ? 2 : 1}
              strokeLinecap="round"
              transform={`rotate(${deg} 160 160)`}
              className={facing || major ? "stroke-current" : "stroke-rp-input"}
            />
          );
        })}
        {CARDINALS.map(([point, deg]) => (
          <g key={point} transform={`rotate(${deg} 160 160) translate(160 70) rotate(${-deg - turn})`}>
            <text
              textAnchor="middle"
              dominantBaseline="central"
              className={cn("fill-current text-[18px] font-semibold", !facing && (point === "n" ? "fill-rp-accent" : "fill-rp-muted"))}
            >
              {t(`letters.${point}`)}
            </text>
          </g>
        ))}
        {bearing !== null ? (
          <g transform={`rotate(${bearing} 160 160)`} data-testid="qibla-needle" className={facing ? undefined : "text-rp-icon"}>
            <path d="M160 58 L171 158 A11 11 0 0 1 149 158 Z" fill="currentColor" />
            <circle cx="160" cy="160" r="4.5" className={facing ? "fill-rp-live" : "fill-rp-surface"} />
            <circle cx="160" cy="34" r="25" fill="currentColor" strokeWidth="4" className={facing ? "stroke-rp-live" : "stroke-rp-surface"} />
            <g transform={`rotate(${-bearing - turn} 160 34)`} className={facing ? "text-rp-live" : "text-rp-on-primary"}>
              <KaabaIcon x="146" y="19" size={28} strokeWidth={1.75} />
            </g>
          </g>
        ) : null}
      </g>
    </svg>
  );
}
