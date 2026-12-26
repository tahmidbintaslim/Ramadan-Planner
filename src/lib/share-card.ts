// The shareable pictures (WhatsApp, Messenger, Facebook): the day's sehri and iftar, and a person's own Ramadan totals.
// Drawn in the browser on a canvas, so they need no server, work offline, and shape Bengali with the page's own fonts.

export interface ShareCard {
  /** "আজকের সেহরি ও ইফতার" */
  title: string;
  /** The district or city. */
  place: string;
  /** The day the times are for. */
  date: string;
  sehri: { label: string; time: string };
  iftar: { label: string; time: string };
  source: string;
  /** Second small line, e.g. that the date depends on the moon; empty for none. */
  note: string;
  appName: string;
  /** Shown without the scheme, e.g. "ramadan.tahmid.space/sehri-iftar/dhaka". */
  link: string;
}

const SIZE = 1080;
const FONT = '"Anek Bangla Variable", "Figtree Variable", system-ui, sans-serif';
const INK = "#F6F1E4";
const GOLD = "#E9C46A";

/** One centred line, shrunk to fit `maxWidth`. */
type Line = (text: string, x: number, y: number, size: number, weight: number, colour: string, maxWidth: number) => void;

/** The 1080 x 1080 arch background with `draw`'s text on it, as a PNG file. `words` is all the text it uses. */
async function cardFile(name: string, words: string, draw: (ctx: CanvasRenderingContext2D, line: Line) => void): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  // Load the glyph subsets this card uses; a failed font falls back to the system's.
  await Promise.allSettled([400, 600].map((w) => document.fonts.load(`${w} 48px "Anek Bangla Variable"`, words)));

  const sky = ctx.createLinearGradient(0, 0, 0, SIZE);
  sky.addColorStop(0, "#0B2F2A");
  sky.addColorStop(1, "#14594C");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // The app's arch, as two quiet lines.
  ctx.strokeStyle = "rgba(233, 196, 106, 0.35)";
  ctx.lineWidth = 3;
  for (const inset of [48, 72]) {
    ctx.beginPath();
    ctx.moveTo(inset, SIZE);
    ctx.lineTo(inset, 420);
    ctx.bezierCurveTo(inset, 200, 300, 90, SIZE / 2, inset);
    ctx.bezierCurveTo(780, 90, SIZE - inset, 200, SIZE - inset, 420);
    ctx.lineTo(SIZE - inset, SIZE);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  const line: Line = (text, x, y, size, weight, colour, maxWidth) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const fit = Math.min(1, maxWidth / ctx.measureText(text).width);
    if (fit < 1) ctx.font = `${weight} ${Math.floor(size * fit)}px ${FONT}`;
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
  };

  draw(ctx, line);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("no image");
  return new File([blob], name, { type: "image/png" });
}

const box = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) => {
  ctx.fillStyle = "rgba(246, 241, 228, 0.1)";
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 36);
  ctx.fill();
};

const footer = (line: Line, card: Pick<ShareCard, "appName" | "link">) => {
  line(card.appName, SIZE / 2, 950, 46, 600, INK, 800);
  line(card.link, SIZE / 2, 1006, 34, 400, GOLD, 860);
};

/** The sehri and iftar picture. */
export function shareCardFile(card: ShareCard): Promise<File> {
  const words = Object.values(card).map((v) => (typeof v === "string" ? v : `${v.label} ${v.time}`)).join(" ");
  return cardFile("sehri-iftar.png", words, (ctx, line) => {
    line(card.title, SIZE / 2, 262, 50, 600, GOLD, 640);
    line(card.place, SIZE / 2, 378, 96, 600, INK, 800);
    line(card.date, SIZE / 2, 452, 40, 400, INK, 820);
    ([card.sehri, card.iftar] as const).forEach((slot, i) => {
      const x = i === 0 ? 318 : 762;
      box(ctx, x - 206, 520, 412, 270);
      line(slot.label, x, 600, 44, 400, INK, 360);
      line(slot.time, x, 724, 104, 600, GOLD, 360);
    });
    line(card.source, SIZE / 2, card.note ? 838 : 858, 32, 400, INK, 860);
    if (card.note) line(card.note, SIZE / 2, 880, 30, 400, INK, 860);
    footer(line, card);
  });
}

export interface RecapCard {
  /** "আমার রমজান ১৪৪৮" */
  title: string;
  /** Only the totals the person chose (one to six). */
  stats: { label: string; value: string }[];
  appName: string;
  link: string;
}

/** A person's own Ramadan totals, two to a row. */
export function recapCardFile(card: RecapCard): Promise<File> {
  const words = [card.title, card.appName, card.link, ...card.stats.flatMap((s) => [s.label, s.value])].join(" ");
  return cardFile("my-ramadan.png", words, (ctx, line) => {
    line(card.title, SIZE / 2, 262, 64, 600, GOLD, 680);
    const rows = Math.ceil(card.stats.length / 2);
    const height = rows === 1 ? 270 : rows === 2 ? 230 : 166;
    const gap = 24;
    const top = 330 + (546 - rows * height - (rows - 1) * gap) / 2;
    card.stats.forEach((stat, i) => {
      const alone = i === card.stats.length - 1 && i % 2 === 0;
      const x = alone ? SIZE / 2 : i % 2 === 0 ? 318 : 762;
      const y = top + Math.floor(i / 2) * (height + gap);
      box(ctx, x - 210, y, 420, height);
      const big = Math.min(104, height * 0.48);
      line(stat.value, x, y + height * 0.55, big, 600, GOLD, 360);
      line(stat.label, x, y + height * 0.86, 38, 400, INK, 372);
    });
    footer(line, card);
  });
}

/** Opens the share sheet with the picture; without one (most desktops) downloads it. */
export async function shareFile(file: File, text: string): Promise<"shared" | "saved" | "cancelled"> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch (e) {
      // The visitor closing the share sheet is not an error.
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      throw e;
    }
  }
  const href = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = href;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
  return "saved";
}
