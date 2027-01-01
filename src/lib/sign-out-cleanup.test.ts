import { describe, expect, it, vi } from "vitest";
const native = vi.hoisted(() => ({ hasNativeReminders: () => true, replaceNativeReminders: vi.fn() }));
vi.mock("@/lib/native-reminders", () => native);
import { clearPersonalDeviceData, personalStorageKeys } from "./sign-out-cleanup";

describe("personalStorageKeys", () => {
  it("removes notes, trackers, reminders and donor ids but keeps device settings", () => {
    const keys = ["rp_location", "rp_clock_format", "rp_known_timings", "rp_quran_arabic_size", "rp_salah_2027-02-10", "rp_quran_last_read_v1",
      "rp_reminder_rules", "rp_quran_bookmarks", "rp_donation_monthly_session", "rp_plan_goals", "theme", "other"];
    expect(personalStorageKeys(keys)).toEqual(["rp_salah_2027-02-10", "rp_quran_last_read_v1", "rp_reminder_rules",
      "rp_quran_bookmarks", "rp_donation_monthly_session", "rp_plan_goals"]);
  });

  it("empties the reminder list the iPhone or Mac keeps", async () => {
    await clearPersonalDeviceData();
    expect(native.replaceNativeReminders).toHaveBeenCalledExactlyOnceWith([]);
  });
});
