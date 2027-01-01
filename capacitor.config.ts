import type { CapacitorConfig } from "@capacitor/cli";

// iOS shell: the app loads the deployed site; native/www only holds the offline fallback page. Android is a
// Trusted Web Activity in android/ (docs/apps.md).
const config: CapacitorConfig = {
  appId: "space.tahmid.ramadanplanner",
  appName: "Ramadan Planner",
  webDir: "native/www",
  server: {
    url: "https://ramadan.tahmid.space",
    // iOS also looks for this as a file in webDir and quits at launch without one: hence the empty-looking native/www/today.
    appStartPath: "/today",
    errorPath: "index.html",
    // The site and Clerk's sign-in hosts; anything else opens in the system browser. No Stripe: the apps show no
    // donation links.
    allowNavigation: [
      "ramadan.tahmid.space",
      "clerk.ramadan.tahmid.space",
      "accounts.ramadan.tahmid.space",
      "*.clerk.accounts.dev",
    ],
  },
  // Marks the app for the site (see the pre-paint script in src/routes/__root.tsx): donation links stay hidden.
  ios: {
    appendUserAgent: "RamadanPlannerApp/ios",
    // Service worker (offline pages) in WKWebView; the domains are WKAppBoundDomains in ios/App/App/Info.plist.
    // Sign-in then needs Clerk's production hosts (clerk./accounts.ramadan.tahmid.space), not the dev host.
    limitsNavigationsToAppBoundDomains: true,
  },
  plugins: {
    // Status bar icons follow the phone's light or dark mode, as the site does; without a backgroundColor so does the
    // strip behind them.
    SystemBars: { style: "DEFAULT", insetsHandling: "native" },
  },
};

export default config;
