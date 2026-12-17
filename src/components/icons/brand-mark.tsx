import type { IconProps } from "@/components/icons/islamic-icons";

/** Brand gold of the lantern's cap, ring, flame and base. */
export const BRAND_GOLD = "#E9C46A";

export interface BrandMarkProps extends IconProps {
  /** "colour": lantern body in currentColor, gold parts filled brand gold (the logo). "mono": everything currentColor. */
  tone?: "colour" | "mono";
}

/**
 * The app's logo mark: the lantern (mark B, Figma brand file node 44:359), drawn on a 96-unit grid.
 * For brand placements only; CrescentIcon stays the semantic icon. Same geometry as scripts/brand/*.svg.
 */
export function BrandMark({ size = 24, tone = "colour", title, className, ...rest }: BrandMarkProps) {
  const gold = tone === "colour" ? BRAND_GOLD : "currentColor";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      // Square crop centred on the glyph (centre 48, 44.25).
      viewBox="8 4.25 80 80"
      width={size}
      height={size}
      fill="none"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? false : true}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      <circle cx="48" cy="15" r="4" stroke={gold} strokeWidth={3} />
      <path d="M36 30L48 20L60 30H36Z" fill={gold} />
      <path
        d="M36 32H60L65 50L60 70H36L31 50L36 32Z"
        stroke="currentColor"
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <ellipse cx="48" cy="52" rx="5.5" ry="9" fill={gold} />
      <rect x="37" y="73" width="22" height="6" rx="3" fill={gold} />
    </svg>
  );
}
