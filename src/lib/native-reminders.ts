// Reminders the device itself keeps: the iPhone app (Capacitor) and the Mac app (src-tauri/src/reminders.rs) hand the
// coming days' list to the system, which shows them with the app closed or offline. The website and app builds without
// this never get past hasNativeReminders().
import type { PermissionState } from "@capacitor/core";

export interface NativeReminder {
  title: string;
  body: string;
  at: Date;
}

type Permission = NotificationPermission | "unsupported";

/** Dispatched when the notification permission was read or asked for, so open screens re-read it. */
export const PERMISSION_EVENT = "rp-notification-permission";

// The module, never the plugin itself, comes out of a promise: the plugin answers to any method name, so `await` would
// take it for a promise (`then`) and hang.
const load = () => import("@capacitor/local-notifications");

type MacBridge = (command: "permission" | "ask" | "replace", args?: object) => Promise<unknown>;
/** The Mac app defines this in the page before any script runs. */
const mac = () => (globalThis as { ramadanPlannerReminders?: MacBridge }).ramadanPlannerReminders;

/** True inside an app that can schedule reminders on the device. Capacitor lists its plugins before any script runs. */
export function hasNativeReminders(): boolean {
  if (mac()) return true;
  const cap = (globalThis as { Capacitor?: { PluginHeaders?: { name: string }[] } }).Capacitor;
  return Boolean(cap?.PluginHeaders?.some((h) => h.name === "LocalNotifications"));
}

let permission: Permission = "unsupported";

function setPermission(display: PermissionState): Permission {
  permission = display === "granted" || display === "denied" ? display : "default";
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PERMISSION_EVENT));
  return permission;
}

/** The last known permission; "unsupported" until refreshNativePermission() has answered. */
export const nativePermission = (): Permission => permission;

/** Read it again: the person can change it in the device's settings at any time. */
export async function refreshNativePermission(): Promise<Permission> {
  const bridge = mac();
  if (bridge) return setPermission((await bridge("permission")) as PermissionState);
  return setPermission((await (await load()).LocalNotifications.checkPermissions()).display);
}

/** Ask. The system shows its question once; after a "no" it answers "denied" without asking. */
export async function requestNativePermission(): Promise<Permission> {
  const bridge = mac();
  if (bridge) return setPermission((await bridge("ask")) as PermissionState);
  return setPermission((await (await load()).LocalNotifications.requestPermissions()).display);
}

// One replacement at a time, in order: the last list wins.
let queue: Promise<void> = Promise.resolve();
// After signing out, an answer still on its way must not put the person's reminders back on a shared device.
let closed = false;

/** Make `list` the only scheduled reminders. */
export function replaceNativeReminders(list: NativeReminder[]): Promise<void> {
  const run = queue.then(() => (closed ? undefined : replace(list)));
  queue = run.catch(() => {});
  return run;
}

/** Signing out: empties the list and keeps it empty until the app is used again (openNativeReminders). */
export function clearNativeReminders(): Promise<void> {
  closed = true;
  const run = queue.then(() => replace([]));
  queue = run.catch(() => {});
  return run;
}

export function openNativeReminders(): void {
  closed = false;
}

/** Ids are 1..n, so a new entry replaces the old one with no gap between. */
async function replace(list: NativeReminder[]): Promise<void> {
  const bridge = mac();
  if (bridge) {
    await bridge("replace", { list: list.map((n) => ({ ...n, at: n.at.getTime() })) });
    return;
  }
  const { LocalNotifications: reminders } = await load();
  if (list.length > 0) {
    // iOS is silent without a sound; a name with no file behind it is the system's own.
    await reminders.schedule({
      notifications: list.map(({ title, body, at }, i) => ({ id: i + 1, title, body, schedule: { at }, sound: "default" })),
    });
  }
  const { notifications } = await reminders.getPending();
  const old = notifications.filter((n) => n.id > list.length).map(({ id }) => ({ id }));
  if (old.length > 0) await reminders.cancel({ notifications: old });
}
