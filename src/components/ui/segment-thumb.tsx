import { cn } from "@/lib/utils"

/**
 * The selected surface of a segmented control. It slides to the chosen segment, so the change is seen as a move, not
 * a swap. The ring marks it in both themes, where the two fills are too close to tell apart. The control is `relative`, its segments are equal columns inset by 2px and sit above this (`relative`).
 */
export function SegmentThumb({ index, count, className }: { index: number; count: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-y-0.5 left-0.5 rounded-rp-sm bg-rp-surface shadow-rp-soft ring-1 ring-rp-accent transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
        className
      )}
      style={{ width: `calc((100% - 4px) / ${count})`, transform: `translateX(${index * 100}%)` }}
    />
  )
}
