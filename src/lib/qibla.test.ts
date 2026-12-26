import { describe, expect, it } from "vitest";
import { angleDelta, compassHeading, qiblaDirection, qiblaFor } from "./qibla";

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
