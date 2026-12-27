import { useSyncExternalStore } from "react";
import type { LocalNotificationsPlugin } from "@capacitor/local-notifications";

/**
 * The iPhone app's local notifications, or undefined in a browser, the Android app and iPhone builds without the plugin.
 * Capacitor puts every native plugin on window.Capacitor.Plugins before a page's own scripts run, also on a page loaded
 * through server.url (JSExport.swift in @capacitor/ios), so none of its JavaScript belongs in the web bundle.
 */
export function nativeNotifications(): LocalNotificationsPlugin | undefined {
  return (globalThis as { Capacitor?: { Plugins?: { LocalNotifications?: LocalNotificationsPlugin } } }).Capacitor?.Plugins
    ?.LocalNotifications;
}

const never = () => () => {};

/** False on the server and while hydrating. */
export function useNativeNotifications(): boolean {
  return useSyncExternalStore(never, () => nativeNotifications() !== undefined, () => false);
}
