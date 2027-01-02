"use client"

import * as React from "react"
import { XIcon } from "lucide-react"
import { Dialog as SheetPrimitive } from "radix-ui"
import { useTranslations } from "@/i18n/use-intl"

import { cn } from "@/lib/utils"

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  animateExit = true,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay> & { animateExit?: boolean }) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50",
        animateExit && "data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

/**
 * Android's back button or gesture closes the open sheet instead of leaving the page (CloseWatcher: Chrome and Android
 * WebView; elsewhere back navigates as before). Inside the portal, so it is mounted only while the sheet is open.
 */
function BackClose({ onBack }: { onBack?: () => void }) {
  const button = React.useRef<HTMLButtonElement>(null)
  const back = React.useRef(onBack)
  React.useEffect(() => {
    back.current = onBack
  }, [onBack])
  React.useEffect(() => {
    const Watcher = (window as { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } }).CloseWatcher
    if (!Watcher) return
    let watcher: InstanceType<typeof Watcher>
    try {
      watcher = new Watcher()
    } catch {
      return // not allowed without a user activation
    }
    watcher.onclose = () => (back.current ? back.current() : button.current?.click())
    return () => watcher.destroy()
  }, [])
  return <SheetPrimitive.Close ref={button} tabIndex={-1} aria-hidden="true" className="hidden" />
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  animateExit = true,
  onBack,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
  animateExit?: boolean
  /** Back goes one step back inside the sheet instead of closing it. */
  onBack?: () => void
}) {
  const tCommon = useTranslations("common")
  const opener = React.useRef<Element | null>(null)

  return (
    <SheetPortal>
      <SheetOverlay animateExit={animateExit} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "bg-background data-[state=open]:animate-in fixed z-50 flex flex-col gap-4 shadow-lg transition data-[state=open]:ease-[cubic-bezier(0.05,0.7,0.1,1)] data-[state=closed]:ease-[cubic-bezier(0.3,0,0.8,0.15)] data-[state=closed]:duration-200 data-[state=open]:duration-350 motion-reduce:animate-none motion-reduce:transition-none",
          animateExit && "data-[state=closed]:animate-out",
          side === "right" &&
            "data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right inset-y-0 right-0 h-full w-3/4 border-l sm:max-w-sm",
          side === "left" &&
            "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left inset-y-0 left-0 h-full w-3/4 border-r sm:max-w-sm",
          side === "top" &&
            "data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top inset-x-0 top-0 h-auto border-b",
          side === "bottom" &&
            "data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom inset-x-0 bottom-0 h-auto border-t",
          className
        )}
        // Focus goes back to what opened the sheet (WCAG 2.4.3): Radix alone does that only for its own Trigger.
        onOpenAutoFocus={(e) => {
          opener.current = document.activeElement
          onOpenAutoFocus?.(e)
        }}
        onCloseAutoFocus={(e) => {
          onCloseAutoFocus?.(e)
          // Opened from a sheet that has closed since (More → Settings): the button of that sheet.
          const el = opener.current?.isConnected ? opener.current : document.querySelector("[data-opens-sheet]")
          if (e.defaultPrevented || !(el instanceof HTMLElement) || el === document.body) return
          e.preventDefault()
          el.focus()
        }}
        {...props}
      >
        {children}
        {/* A watcher serves once, so each step back has its own. */}
        <BackClose key={onBack ? "step" : "close"} onBack={onBack} />
        {showCloseButton && (
          <SheetPrimitive.Close className="ring-offset-background focus-visible:ring-ring data-[state=open]:bg-secondary absolute top-2 right-2 flex size-12 items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus:outline-hidden disabled:pointer-events-none">
            <XIcon className="size-4" />
            <span className="sr-only">{tCommon("close")}</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
