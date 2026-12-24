// The shareable sehri and iftar picture (WhatsApp, Messenger, Facebook): drawn in the browser on a canvas, so it needs
// no server, works offline, and shapes Bengali with the page's own fonts.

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

/** Draws the 1080 x 1080 card and returns it as a PNG file. */
export async function shareCardFile(card: ShareCard): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  const words = Object.values(card).map((v) => (typeof v === "string" ? v : `${v.label} ${v.time}`)).join(" ");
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
  /** One centred line, shrunk to fit `maxWidth`. */
  const line = (text: string, x: number, y: number, size: number, weight: number, colour: string, maxWidth: number) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const fit = Math.min(1, maxWidth / ctx.measureText(text).width);
    if (fit < 1) ctx.font = `${weight} ${Math.floor(size * fit)}px ${FONT}`;
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
  };

  line(card.title, SIZE / 2, 262, 50, 600, GOLD, 640);
  line(card.place, SIZE / 2, 378, 96, 600, INK, 800);
  line(card.date, SIZE / 2, 452, 40, 400, INK, 820);
  ([card.sehri, card.iftar] as const).forEach((slot, i) => {
    const x = i === 0 ? 318 : 762;
    ctx.fillStyle = "rgba(246, 241, 228, 0.1)";
    ctx.beginPath();
    ctx.roundRect(x - 206, 520, 412, 270, 36);
    ctx.fill();
    line(slot.label, x, 600, 44, 400, INK, 360);
    line(slot.time, x, 724, 104, 600, GOLD, 360);
  });
  line(card.source, SIZE / 2, card.note ? 838 : 858, 32, 400, INK, 860);
  if (card.note) line(card.note, SIZE / 2, 880, 30, 400, INK, 860);
  line(card.appName, SIZE / 2, 950, 46, 600, INK, 800);
  line(card.link, SIZE / 2, 1006, 34, 400, GOLD, 860);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("no image");
  return new File([blob], "sehri-iftar.png", { type: "image/png" });
}
