// The direction of the Kaaba, worked out on the device from coordinates alone (offline, no request), and the phone's
// compass heading from its orientation sensor.

const KAABA = { lat: 21.4225, lng: 39.8262 };
const EARTH_KM = 6371;
const RAD = Math.PI / 180;
const norm = (deg: number) => ((deg % 360) + 360) % 360;

interface Place {
  lat: number;
  lng: number;
}

/** Initial great-circle bearing between two places, in degrees clockwise from true north. */
export function bearingTo(from: Place, to: Place): number {
  const [p1, p2, dl] = [from.lat * RAD, to.lat * RAD, (to.lng - from.lng) * RAD];
  return norm(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / RAD);
}

function kmBetween(from: Place, to: Place): number {
  const [p1, p2, dl] = [from.lat * RAD, to.lat * RAD, (to.lng - from.lng) * RAD];
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(a));
}

/** The bearing to the Kaaba and the distance. */
export function qiblaFor(lat: number, lng: number): { bearing: number; km: number } {
  return { bearing: bearingTo({ lat, lng }, KAABA), km: kmBetween({ lat, lng }, KAABA) };
}

/** The shortest way over the globe to the Kaaba, as [lat, lng] points for a map. Longitudes run on past 180 instead of jumping. */
export function qiblaPath(lat: number, lng: number): [number, number][] {
  const [p1, l1, p2, l2] = [lat * RAD, lng * RAD, KAABA.lat * RAD, KAABA.lng * RAD];
  const whole = kmBetween({ lat, lng }, KAABA) / EARTH_KM;
  const path: [number, number][] = [[lat, lng]];
  if (whole < 1e-9) return path;
  const STEPS = 64;
  for (let i = 1; i <= STEPS; i++) {
    const f = i / STEPS;
    const [a, b] = [Math.sin((1 - f) * whole) / Math.sin(whole), Math.sin(f * whole) / Math.sin(whole)];
    const x = a * Math.cos(p1) * Math.cos(l1) + b * Math.cos(p2) * Math.cos(l2);
    const y = a * Math.cos(p1) * Math.sin(l1) + b * Math.cos(p2) * Math.sin(l2);
    const z = a * Math.sin(p1) + b * Math.sin(p2);
    const before = path[i - 1][1];
    path.push([Math.atan2(z, Math.hypot(x, y)) / RAD, before + angleDelta(Math.atan2(y, x) / RAD, before)]);
  }
  return path;
}

/** A position as the browser gives it: metres, metres a second, degrees. */
export interface Fix extends Place {
  accuracy: number;
  heading?: number | null;
  speed?: number | null;
}

const MIN_MOVE_M = 10;

/** Which way someone walks or drives: the device's own answer, else from two places further apart than their error. Null: not moving. */
export function movementHeading(from: Fix, to: Fix): number | null {
  if (typeof to.heading === "number" && Number.isFinite(to.heading)) return (to.speed ?? 0) > 0.5 ? norm(to.heading) : null;
  return kmBetween(from, to) * 1000 >= Math.max(MIN_MOVE_M, from.accuracy, to.accuracy) ? bearingTo(from, to) : null;
}

/** Signed shortest turn from `from` to `to`: positive is clockwise (to the right). */
export function angleDelta(to: number, from: number): number {
  return norm(to - from + 180) - 180;
}

const POINTS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export type CompassPoint = (typeof POINTS)[number];
export type Cardinal = "n" | "e" | "s" | "w";

/** The nearest of eight points; a cardinal that is 3° or more off also says which way ("west, slightly north"). */
export function qiblaDirection(bearing: number): { main: CompassPoint; toward?: Cardinal } {
  const i = Math.round(bearing / 45) % 8;
  const off = angleDelta(bearing, i * 45);
  if (i % 2 === 1 || Math.abs(off) < 3) return { main: POINTS[i] };
  return { main: POINTS[i], toward: POINTS[(i + (off > 0 ? 2 : 6)) % 8] as Cardinal };
}

export interface OrientationReading {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute?: boolean;
  /** iOS only: degrees clockwise from magnetic north, and its error (negative: not calibrated). */
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

/**
 * Where the top of the screen points, in degrees clockwise from north, or null when the reading is not a compass one.
 * `screenAngle` is screen.orientation.angle (90 = the phone was turned anticlockwise into landscape).
 */
export function compassHeading(e: OrientationReading, screenAngle: number): number | null {
  if (typeof e.webkitCompassHeading === "number") {
    if (!Number.isFinite(e.webkitCompassHeading) || (e.webkitCompassAccuracy ?? 0) < 0) return null;
    return norm(e.webkitCompassHeading + screenAngle);
  }
  if (!e.absolute || e.alpha === null || e.beta === null || e.gamma === null) return null;
  const [sa, ca, sb, cb, sg, cg] = [e.alpha, e.beta, e.gamma].flatMap((d) => [Math.sin(d * RAD), Math.cos(d * RAD)]);
  const [ss, cs] = [Math.sin(screenAngle * RAD), Math.cos(screenAngle * RAD)];
  // Device axes on the ground (east, north), from the W3C rotation matrix Z(alpha) X(beta) Y(gamma). The screen's up
  // direction plus the direction behind the screen: the first vanishes when the phone is upright, the second when flat.
  const east = ss * (ca * cg - sa * sb * sg) - cs * cb * sa - (cg * sa * sb + ca * sg);
  const north = ss * (sa * cg + ca * sb * sg) + cs * cb * ca - (sa * sg - ca * cg * sb);
  return norm(Math.atan2(east, north) / RAD);
}
