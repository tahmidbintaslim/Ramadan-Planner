/** The tasbih as a ring of beads, filled clockwise from the top. Decoration: the counter's label says the numbers. */
export function BeadRing({ total, filled }: { total: number; filled: number }) {
  // The bead's radius leaves a small gap between neighbours; few beads stay a sensible size.
  const r = Math.min(9, (Math.PI * 100) / Math.max(total, 1) - 1.2);
  return (
    <svg viewBox="-112 -112 224 224" aria-hidden="true" className="absolute inset-0 size-full">
      <circle r="100" fill="none" strokeWidth="1.5" className="stroke-rp-rule" />
      {Array.from({ length: total }, (_, i) => {
        const angle = (i / total) * 2 * Math.PI - Math.PI / 2;
        // Rounded: the server and the browser may print the last digits of cos/sin differently (hydration).
        return (
          <circle
            key={i}
            cx={(100 * Math.cos(angle)).toFixed(2)}
            cy={(100 * Math.sin(angle)).toFixed(2)}
            r={r.toFixed(2)}
            strokeWidth="1.5"
            data-filled={i < filled}
            className={
              i < filled
                ? "fill-rp-accent stroke-rp-accent transition-colors motion-reduce:transition-none"
                : "fill-rp-accent-tint stroke-rp-strong transition-colors motion-reduce:transition-none"
            }
          />
        );
      })}
    </svg>
  );
}
