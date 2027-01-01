import { getDailyLogAction, saveDailyLogAction } from "@/actions/planner";
import { KHATAM_KEY, parseKhatam } from "@/lib/khatam";

let queue: Promise<unknown> = Promise.resolve();

/**
 * Notes today's highest finished juz in a signed-in user's daily log, so the day counts as a Quran day on their other
 * devices. One save at a time, each reading the marks as they are then: quick taps cannot finish out of order. The marks
 * themselves stay on the device, so a failed save loses nothing here.
 */
export function logJuzToday(juz: number, day: number, todayISO: string): Promise<unknown> {
  queue = queue
    .then(async () => {
      const res = await getDailyLogAction(day, todayISO);
      if (!res.ok) return;
      const quran = res.data?.quran ?? { para: "", surah: "", ayah: "", pages: "" };
      const today = Object.entries(parseKhatam(localStorage.getItem(KHATAM_KEY)))
        .filter(([, date]) => date === todayISO)
        .map(([n]) => Number(n));
      // Unmarking clears only the juz it noted, never a para from another device.
      if (today.length === 0 && quran.para !== String(juz)) return;
      const para = today.length > 0 ? String(Math.max(...today)) : "";
      if (para !== quran.para) await saveDailyLogAction({ day, logDate: todayISO, quran: { ...quran, para } });
    })
    .catch(() => {});
  return queue;
}
