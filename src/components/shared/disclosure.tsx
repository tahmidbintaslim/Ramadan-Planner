import type { ReactNode } from "react";
import { ChevronRightIcon } from "@/components/icons/islamic-icons";

/** The card around one or more Disclosure rows. */
export const DISCLOSURES = "divide-y divide-rp-rule overflow-hidden rounded-rp-md bg-rp-surface";

/** Help text folded behind its heading (native details: works by keyboard, by screen reader and without JavaScript). */
export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 outline-none transition-colors hover:bg-rp-accent-tint/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rp-focus [&::-webkit-details-marker]:hidden">
        <span role="heading" aria-level={2} className="rp-row text-rp-ink">
          {title}
        </span>
        <ChevronRightIcon size={20} className="shrink-0 text-rp-muted transition-transform group-open:rotate-90 motion-reduce:transition-none" />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
