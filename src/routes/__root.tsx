import { useCallback, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { HeadContent, Scripts, createRootRoute, useRouter, useRouterState } from "@tanstack/react-router";
import { ClerkProvider } from "@clerk/tanstack-react-start";
import { Analytics } from "@vercel/analytics/react";
import appCss from "@/styles/globals.css?url";
// The one font worth preloading per locale: the display/UI face every screen paints first (titles, rows, times).
// Same file the stylesheet's @font-face points at, so Vite emits it once. Bengali: Anek Bangla variable, bengali
// subset, weights 400-700 (scripts/build-bengali-font.py).
import uiFontBn from "@/styles/fonts/anek-bangla-bengali-400-700.woff2?url";
// English pages: Figtree variable, latin subset.
import uiFontLatin from "@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2?url";
import { getLocaleAndMessages } from "@/i18n/load";
import { needsClerk } from "@/lib/needs-clerk";
import { watchPlaceCookie } from "@/lib/place-cookie";
import { signedInFromCookie } from "@/lib/user-location";
import { AppIntlProvider } from "@/i18n/provider";
import { useFillAccountPlace } from "@/hooks/use-place-saved";
import { AuthProvider } from "@/components/providers/auth-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { SettingsPopup } from "@/components/settings/settings-popup";
import { AccessibilitySidebar } from "@/components/shared/accessibility-sidebar";
import { LOCATION_STORAGE_KEY } from "@/lib/user-location";
import { NotFound } from "@/components/shared/not-found";
import { Toaster } from "@/components/ui/sonner";

// Runs before paint. Sets the theme-color meta, and marks the store apps on <html data-app="android|ios"> so
// donation links and cards (.rp-web-only, links to /support and /pricing) never show there: store rules require
// in-app purchase for tips to a developer. The Android app opens /today?app=android (remembered for the session);
// the iOS shell adds "RamadanPlannerApp/ios" to its user agent.
const THEME_COLOR_SCRIPT = `try{var t=localStorage.getItem("theme");var d=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d?"#0B1A17":"#F4F7F6")}catch(e){}try{var q=new URLSearchParams(location.search).get("app");var a=q==="android"||q==="ios"?q:sessionStorage.getItem("rp_app")||((/RamadanPlannerApp.(ios|android)/.exec(navigator.userAgent)||[])[1])||(document.referrer.indexOf("android-app://")===0?"android":"");if(a){sessionStorage.setItem("rp_app",a);document.documentElement.setAttribute("data-app",a)}}catch(e){}`;

// A device's first /today goes to /welcome before anything is drawn: waiting for hydration cost a slow phone two
// seconds (#55). useOnboardingGate decides the rest (a damaged saved place, navigation inside the app).
const FIRST_RUN_SCRIPT = `try{if(/^\\/today\\/?$/.test(location.pathname)&&localStorage.getItem("${LOCATION_STORAGE_KEY}")===null)location.replace("/welcome"+location.search)}catch(e){}`;

/**
 * Clerk's Bengali strings (73 KB), loaded only where Clerk shows its own text: the sign-in and sign-up pages, and the
 * account menu of someone signed in. Clerk takes them after it has started.
 */
function useClerkBengali(locale: string): ComponentProps<typeof ClerkProvider>["localization"] {
  const onAuthPage = useRouterState({ select: (s) => /^\/sign-(in|up)/.test(s.location.pathname) });
  const [strings, setStrings] = useState<ComponentProps<typeof ClerkProvider>["localization"]>();
  useEffect(() => {
    if (locale !== "bn" || strings || !(onAuthPage || signedInFromCookie(document.cookie))) return;
    // Not loaded (offline): Clerk cannot load either, or keeps its English text.
    import("@/lib/clerk-bn").then((m) => setStrings(m.CLERK_BN)).catch(() => {});
  }, [locale, strings, onAuthPage]);
  return locale === "bn" ? strings : undefined;
}

export const Route = createRootRoute({
  // ?lang=en (or bn) picks the language for this URL: each language has its own indexable address (hreflang).
  validateSearch: (search: Record<string, unknown>): { lang?: "bn" | "en" } =>
    search.lang === "en" || search.lang === "bn" ? { lang: search.lang } : {},
  loaderDeps: ({ search }) => ({ lang: search.lang }),
  loader: ({ deps }) => getLocaleAndMessages({ data: deps.lang }),
  // Messages never go stale on their own; a locale switch calls router.invalidate() to reload.
  staleTime: Infinity,
  head: ({ loaderData }) => {
    const common = (loaderData?.messages as { common?: Record<string, string> } | undefined)?.common;
    const title = common?.metaTitle ?? "Ramadan Planner";
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        // Chrome's "Translate page?" covered the top of Bengali pages, and it would machine-translate ayahs and duas.
        { name: "google", content: "notranslate" },
        { title },
        { name: "description", content: common?.metaDescription ?? "" },
        { property: "og:title", content: title },
        { property: "og:description", content: common?.metaOgDescription ?? "" },
        { property: "og:type", content: "website" },
        // Light value; ThemeColorSync switches it to the Night value (#0B1A17) when the .dark class is active.
        { name: "theme-color", content: "#F4F7F6" },
      ],
      links: [
        {
          rel: "preload",
          href: loaderData?.locale === "en" ? uiFontLatin : uiFontBn,
          as: "font",
          type: "font/woff2",
          crossOrigin: "anonymous",
        },
        { rel: "stylesheet", href: appCss },
        { rel: "icon", href: "/favicon.ico", sizes: "any" },
        { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
        { rel: "manifest", href: "/manifest.webmanifest", crossOrigin: "use-credentials" },
        { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
      ],
    };
  },
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
});

/** The offline worker for every visitor (it caches only static, user-independent files; see public/sw.js). */
// Cloudflare Web Analytics: cookie-free page views and Core Web Vitals (CSP hosts in vercel.json).
// Loads only on the production host, so local runs, e2e tests and preview deploys send nothing
// (the beacon's endpoint rejects other origins, which would show up as console errors).
const CF_BEACON_HOST = "ramadan.tahmid.space";
const CF_BEACON_TOKEN = "5f508955c32b4bb6a33381be97464e81";

function CloudflareBeacon() {
  useEffect(() => {
    if (window.location.hostname !== CF_BEACON_HOST) return;
    if (document.querySelector("script[data-cf-beacon]")) return;
    const script = document.createElement("script");
    script.defer = true;
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.setAttribute("data-cf-beacon", JSON.stringify({ token: CF_BEACON_TOKEN }));
    document.head.appendChild(script);
  }, []);
  return null;
}

function ServiceWorkerRegistration() {
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

/** Keeps the place cookie (src/lib/place-cookie.ts) in step with the place stored on this device. */
function PlaceCookie() {
  useEffect(watchPlaceCookie, []);
  return null;
}

/** Reminders use the account's place: a new account takes the one set on this device. */
function AccountPlace() {
  useFillAccountPlace();
  return null;
}

/** A guest's document has no Clerk; the cookie shows a session that began since (another tab, or before Back). */
const sessionStartedElsewhere = () => !needsClerk() && signedInFromCookie(document.cookie);

/**
 * Back/forward can show a page as it was when left, in the old language after a language switch or signed in
 * after signing out: from the page cache (bfcache), or as a full load of the cached HTML (history navigation reuses
 * it without asking the server). Reload the loaders (messages follow the cookie) in both cases.
 * A guest's document is loaded again whole once a session has started, also when its tab is used again.
 */
function PageCacheRefresh() {
  const router = useRouter();
  useEffect(() => {
    const onUse = () => {
      // Leaving also fires visibilitychange (hidden): a reload then would cancel that navigation.
      if (document.visibilityState === "visible" && sessionStartedElsewhere()) window.location.reload();
    };
    window.addEventListener("focus", onUse);
    document.addEventListener("visibilitychange", onUse);
    return () => {
      window.removeEventListener("focus", onUse);
      document.removeEventListener("visibilitychange", onUse);
    };
  }, []);
  const refresh = useCallback(() => {
    if (sessionStartedElsewhere()) window.location.reload();
    else void router.invalidate();
  }, [router]);
  useEffect(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type === "back_forward") refresh();
  }, [refresh]);
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) refresh();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [refresh]);
  return null;
}

/** Clerk's forms in the app's own colours (the tokens follow light and dark) with 44px controls and 16px fields (no zoom on iPhone). */
const TAP = { minHeight: "2.75rem" };
const EDGE = { border: 0, boxShadow: "0 0 0 1px var(--rp-border-input) !important" }; // Clerk draws its edges as shadows
const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: "var(--rp-fill-primary)",
    colorPrimaryForeground: "var(--rp-text-on-primary)",
    colorBackground: "var(--rp-bg-surface)",
    colorForeground: "var(--rp-text-primary)",
    colorMuted: "var(--rp-bg-page)",
    colorMutedForeground: "var(--rp-text-secondary)",
    colorNeutral: "var(--rp-text-primary)",
    colorInput: "var(--rp-bg-surface)",
    colorInputForeground: "var(--rp-text-primary)",
    colorRing: "var(--rp-border-focus)",
    colorDanger: "var(--destructive)",
    fontFamily: "inherit",
    fontSize: "0.9375rem",
    borderRadius: "0.75rem",
  },
  elements: {
    card: { paddingInline: "1.5rem" },
    footerAction: { alignItems: "center" },
    formButtonPrimary: TAP,
    socialButtonsIconButton: { ...TAP, ...EDGE },
    socialButtonsBlockButton: { ...TAP, ...EDGE },
    formFieldInput: {
      ...TAP,
      ...EDGE,
      fontSize: "1rem",
      "&:focus": { boxShadow: "0 0 0 2px var(--rp-border-focus) !important" },
      "&[aria-invalid=true]": { boxShadow: "0 0 0 2px var(--destructive) !important" },
    },
    formFieldInputShowPasswordButton: { minHeight: "2.75rem", minWidth: "2.75rem" },
    footerActionLink: { color: "var(--rp-text-accent)", paddingBlock: "0.75rem", whiteSpace: "nowrap" },
  },
};

function RootDocument({ children }: { children: ReactNode }) {
  const { locale, messages } = Route.useLoaderData();
  const nonce = useRouter().options.ssr?.nonce;
  const localization = useClerkBengali(locale);
  const onAuthPage = useRouterState({ select: (s) => s.matches.some((m) => m.routeId === "/_auth") });
  const [clerk] = useState(() => needsClerk(onAuthPage));
  return (
    // suppressHydrationWarning: next-themes sets the theme class on <html> before hydration.
    <html lang={locale} data-clerk={clerk ? "" : undefined} suppressHydrationWarning>
      <head>
        {/* First, and so before the stylesheet: a script after it waits for it. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: FIRST_RUN_SCRIPT }} />
        <HeadContent />
        {/* Before hydration: next-themes' own script sets the .dark class; this sets the matching theme-color. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_COLOR_SCRIPT }} />
      </head>
      <body className="antialiased bg-background text-foreground">
        {/* Bengali sign-in and sign-up in the Bengali UI (#48; Clerk's Bengali strings), in the app's teal and type. */}
        <ClerkProvider
          // Without a key the provider still answers "signed out" from the server's state, but downloads nothing.
          {...(clerk ? {} : { publishableKey: "" })}
          localization={localization}
          appearance={CLERK_APPEARANCE}
        >
          <AppIntlProvider locale={locale} messages={messages}>
            <ThemeProvider>
              <AuthProvider>
                {children}
                <AccountPlace />
                <SettingsPopup />
              </AuthProvider>
              <AccessibilitySidebar />
              <Toaster />
            </ThemeProvider>
          </AppIntlProvider>
        </ClerkProvider>
        <ServiceWorkerRegistration />
        <PlaceCookie />
        <PageCacheRefresh />
        <Analytics />
        <CloudflareBeacon />
        <Scripts />
      </body>
    </html>
  );
}
