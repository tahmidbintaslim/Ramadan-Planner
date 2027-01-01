import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const plugin = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  schedule: vi.fn(),
  getPending: vi.fn(),
  cancel: vi.fn(),
}));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: plugin }));

import {
  clearNativeReminders,
  hasNativeReminders,
  nativePermission,
  openNativeReminders,
  refreshNativePermission,
  replaceNativeReminders,
  requestNativePermission,
} from "./native-reminders";
import { hasPushSubscription, pushSupported, subscribeToPush } from "./push-subscribe";

const shell = (...names: string[]) => vi.stubGlobal("Capacitor", { PluginHeaders: names.map((name) => ({ name })) });

describe("native reminders", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    shell("LocalNotifications");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is off on the website and in an app build without the plugin", () => {
    expect(hasNativeReminders()).toBe(true);
    shell("Browser");
    expect(hasNativeReminders()).toBe(false);
    vi.unstubAllGlobals();
    expect(hasNativeReminders()).toBe(false);
  });

  it("reads and asks the phone's permission, and stands in for push on the reminder screens", async () => {
    plugin.checkPermissions.mockResolvedValue({ display: "prompt" });
    await refreshNativePermission();
    expect(nativePermission()).toBe("default");
    expect(pushSupported()).toBe(true);
    expect(await hasPushSubscription()).toBe(false);

    plugin.requestPermissions.mockResolvedValue({ display: "denied" });
    expect(await subscribeToPush()).toBe("denied");
    // Refused without a question (a Mac app that is not signed): not the person's answer.
    plugin.requestPermissions.mockResolvedValue({ display: "prompt" });
    expect(await subscribeToPush()).toBe("error");
    plugin.requestPermissions.mockResolvedValue({ display: "granted" });
    expect(await requestNativePermission()).toBe("granted");
    expect(await hasPushSubscription()).toBe(true);
  });

  it("puts the new list in place, then removes what is left of the old one", async () => {
    plugin.getPending.mockResolvedValue({ notifications: [{ id: 1 }, { id: 2 }, { id: 3 }] });
    const at = new Date("2027-02-20T11:48:00Z");
    await replaceNativeReminders([{ title: "Iftar", body: "Soon", at }]);
    expect(plugin.schedule).toHaveBeenCalledWith({
      notifications: [{ id: 1, title: "Iftar", body: "Soon", schedule: { at }, sound: "default" }],
    });
    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 2 }, { id: 3 }] });
  });

  it("an empty list only removes, and nothing to remove is not an error", async () => {
    plugin.getPending.mockResolvedValue({ notifications: [] });
    await replaceNativeReminders([]);
    expect(plugin.schedule).not.toHaveBeenCalled();
    expect(plugin.cancel).not.toHaveBeenCalled();
  });

  it("after signing out nothing is scheduled any more, until somebody uses the app again", async () => {
    const reminder = { title: "Mine", body: "", at: new Date("2027-02-20T11:48:00Z") };
    let answer: (pending: { notifications: { id: number }[] }) => void = () => {};
    plugin.getPending.mockReturnValueOnce(new Promise((r) => (answer = r)));
    const running = replaceNativeReminders([reminder]);
    await vi.waitFor(() => expect(plugin.schedule).toHaveBeenCalledOnce());
    plugin.getPending.mockResolvedValue({ notifications: [{ id: 1 }] });
    const cleared = clearNativeReminders();
    const late = replaceNativeReminders([reminder]); // the account's rules arrived after the clearing
    expect(plugin.cancel).not.toHaveBeenCalled(); // one at a time
    answer({ notifications: [{ id: 1 }] });
    await Promise.all([running, cleared, late]);
    expect(plugin.schedule).toHaveBeenCalledOnce();
    expect(plugin.cancel).toHaveBeenLastCalledWith({ notifications: [{ id: 1 }] });
    openNativeReminders();
    await replaceNativeReminders([reminder]);
    expect(plugin.schedule).toHaveBeenCalledTimes(2);
  });

  it("speaks to the Mac app's own commands when they are there", async () => {
    vi.unstubAllGlobals();
    const bridge = vi.fn(async (command: string) => ({ permission: "prompt", ask: "granted" })[command]);
    vi.stubGlobal("ramadanPlannerReminders", bridge);
    expect(hasNativeReminders()).toBe(true);
    expect(await refreshNativePermission()).toBe("default");
    expect(await requestNativePermission()).toBe("granted");
    const at = new Date("2027-02-20T11:48:00Z");
    await replaceNativeReminders([{ title: "Iftar", body: "Soon", at }]);
    expect(bridge).toHaveBeenLastCalledWith("replace", { list: [{ title: "Iftar", body: "Soon", at: at.getTime() }] });
    expect(plugin.schedule).not.toHaveBeenCalled();
  });
});
