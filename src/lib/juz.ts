import type { LastRead } from "@/lib/quran-last-read";

/** Where each juz (para) 1..30 begins, as [surah, ayah]. Checked against Tanzil's metadata (api.alquran.cloud/v1/meta). */
export const JUZ_STARTS: readonly (readonly [surah: number, ayah: number])[] = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

export const juzStart = (juz: number): LastRead => ({ surah: JUZ_STARTS[juz - 1][0], ayah: JUZ_STARTS[juz - 1][1] });
