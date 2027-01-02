import { describe, expect, it } from "vitest";
import { angleDelta, bearingTo, compassHeading, movementHeading, qiblaDirection, qiblaFor, qiblaPath } from "./qibla";

describe("qiblaFor", () => {
  // Expected values from a separate vector calculation (tangent-plane dot products), not from this formula.
  it.each([
    ["Dhaka", 23.81, 90.41, 277.6, 5200],
    ["London", 51.51, -0.13, 119, 4793],
    ["New York", 40.71, -74.01, 58.5, 10306],
    ["Jakarta", -6.2, 106.85, 295.1, 7920],
    ["Sydney", -33.87, 151.21, 277.5, 13236],
    ["Cape Town", -33.92, 18.42, 23.4, 6500],
    ["Istanbul", 41.01, 28.98, 151.6, 2400],
  ])("%s", (_name, lat, lng, bearing, km) => {
    const q = qiblaFor(lat, lng);
    expect(q.bearing).toBeCloseTo(bearing, 0);
    expect(Math.abs(q.km - km) / km).toBeLessThan(0.01);
  });
});

it("angleDelta is the signed shortest turn", () => {
  expect(angleDelta(10, 350)).toBe(20);
  expect(angleDelta(350, 10)).toBe(-20);
  expect(angleDelta(277, 277)).toBe(0);
});

it("names the direction", () => {
  expect(qiblaDirection(277.6)).toEqual({ main: "w", toward: "n" });
  expect(qiblaDirection(265)).toEqual({ main: "w", toward: "s" });
  expect(qiblaDirection(270.5)).toEqual({ main: "w" });
  expect(qiblaDirection(295.1)).toEqual({ main: "nw" });
  expect(qiblaDirection(119)).toEqual({ main: "se" });
  expect(qiblaDirection(359)).toEqual({ main: "n" });
  expect(qiblaDirection(5)).toEqual({ main: "n", toward: "e" });
  expect(qiblaDirection(355)).toEqual({ main: "n", toward: "w" });
});

describe("compassHeading", () => {
  const near = (e: Parameters<typeof compassHeading>[0], screenAngle: number, want: number) =>
    expect(Math.abs(angleDelta(compassHeading(e, screenAngle)!, want))).toBeLessThan(0.01);

  it("uses iOS's own heading, corrected for a rotated screen", () => {
    near({ webkitCompassHeading: 270, alpha: 12, beta: 0, gamma: 0 }, 0, 270);
    // Turned anticlockwise into landscape while facing north: the phone's top points west.
    near({ webkitCompassHeading: 270, alpha: 0, beta: 0, gamma: 0 }, 90, 0);
  });
  it("reads an absolute alpha lying flat, tilted, upright and rotated", () => {
    near({ absolute: true, alpha: 90, beta: 0, gamma: 0 }, 0, 270);
    near({ absolute: true, alpha: 90, beta: 45, gamma: 0 }, 0, 270);
    near({ absolute: true, alpha: 90, beta: 89, gamma: 0 }, 0, 270);
    near({ absolute: true, alpha: 90, beta: 0, gamma: 0 }, 90, 0);
    near({ absolute: true, alpha: 270, beta: 0, gamma: 0 }, 270, 0);
    near({ absolute: true, alpha: 180, beta: 0, gamma: 0 }, 180, 0);
  });
  it("ignores readings that are not a compass", () => {
    expect(compassHeading({ absolute: false, alpha: 90, beta: 0, gamma: 0 }, 0)).toBeNull();
    expect(compassHeading({ absolute: true, alpha: null, beta: null, gamma: null }, 0)).toBeNull();
    expect(compassHeading({ webkitCompassHeading: 10, webkitCompassAccuracy: -1, alpha: 1, beta: 0, gamma: 0 }, 0)).toBeNull();
  });
});

describe("qiblaPath", () => {
  it("runs from the place to the Kaaba along the shortest way, without jumping at the date line", () => {
    for (const [lat, lng] of [[23.81, 90.41], [40.71, -74.01], [-36.85, 174.76], [21.3, -157.86]] as const) {
      const path = qiblaPath(lat, lng);
      expect(path[0]).toEqual([lat, lng]);
      const [endLat, endLng] = path.at(-1)!;
      expect(endLat).toBeCloseTo(21.4225, 3);
      expect(Math.abs(angleDelta(endLng, 39.8262))).toBeLessThan(0.01);
      for (let i = 1; i < path.length; i++) expect(Math.abs(path[i][1] - path[i - 1][1])).toBeLessThan(60);
      // It leaves in the direction the compass shows.
      expect(Math.abs(angleDelta(bearingTo({ lat, lng }, { lat: path[1][0], lng: path[1][1] }), qiblaFor(lat, lng).bearing))).toBeLessThan(0.5);
    }
  });
});

describe("movementHeading", () => {
  const at = { lat: 23.81, lng: 90.41, accuracy: 8 };
  it("uses the device's own heading while it moves", () => {
    expect(movementHeading(at, { ...at, heading: 45, speed: 1.4 })).toBe(45);
    expect(movementHeading(at, { ...at, heading: 45, speed: 0 })).toBeNull();
  });
  it("else compares two places, once they are further apart than the error", () => {
    const north = (m: number, accuracy = 8) => ({ lat: at.lat + m / 111_195, lng: at.lng, accuracy });
    expect(movementHeading(at, north(6))).toBeNull();
    expect(movementHeading(at, north(12))).toBeCloseTo(0, 1);
    expect(movementHeading(at, north(12, 40))).toBeNull();
    // Standing still: a rough first position (Wi-Fi), then a good one (GPS) 500 m away.
    expect(movementHeading({ ...at, accuracy: 1000 }, north(500, 5))).toBeNull();
    expect(movementHeading(at, { lat: at.lat, lng: at.lng + 0.0005, accuracy: 5 })).toBeCloseTo(90, 0);
  });
});
