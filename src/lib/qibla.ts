// The direction of the Kaaba, worked out on the device from coordinates alone (offline, no request), and the phone's
// compass heading from its orientation sensor.

const KAABA = { lat: 21.4225, lng: 39.8262 };
const EARTH_KM = 6371;
const RAD = Math.PI / 180;
const norm = (deg: number) => ((deg % 360) + 360) % 360;

/** Initial great-circle bearing to the Kaaba (degrees clockwise from true north) and the distance. */
export function qiblaFor(lat: number, lng: number): { bearing: number; km: number } {
  const [p1, p2, dl] = [lat * RAD, KAABA.lat * RAD, (KAABA.lng - lng) * RAD];
  const bearing = norm(Math.atan2(Math.sin(dl), Math.cos(p1) * Math.tan(p2) - Math.sin(p1) * Math.cos(dl)) / RAD);
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return { bearing, km: 2 * EARTH_KM * Math.asin(Math.sqrt(a)) };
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
