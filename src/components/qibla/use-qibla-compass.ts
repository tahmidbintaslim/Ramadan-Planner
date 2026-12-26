"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { angleDelta, compassHeading, type OrientationReading } from "@/lib/qibla";

/**
 * ask: iOS wants a tap before it shares the sensor. on: live. calibrate: iOS says the reading is not valid yet.
 * none: no compass answered (most computers), though a late reading still switches to "on".
 */
export type CompassStatus = "checking" | "ask" | "on" | "calibrate" | "denied" | "none";

/** Facing within FACE_ON degrees; it stays "facing" until FACE_OFF, so a shaking hand does not flicker. */
const FACE_ON = 5;
const FACE_OFF = 8;
const SMOOTH_MS = 120;
const NO_SENSOR_MS = 2500;

type Permission = { requestPermission?: () => Promise<"granted" | "denied"> };
const permissionApi = () => (typeof DeviceOrientationEvent === "undefined" ? null : (DeviceOrientationEvent as unknown as Permission));
const screenAngle = () => screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;

/**
 * The phone's compass against `bearing` (null: do not listen). `heading` is smoothed and never jumps at north (it runs
 * past 360), so the dial can be rotated by it directly. `onFacing` runs each time the phone comes to face the Qibla.
 */
export function useQiblaCompass(bearing: number | null, onFacing: () => void) {
  const [status, setStatus] = useState<CompassStatus>("checking");
  const [reading, setReading] = useState<{ heading: number; facing: boolean; poor: boolean } | null>(null);
  const facingCallback = useRef(onFacing);
  useEffect(() => {
    facingCallback.current = onFacing;
  }, [onFacing]);

  // iOS answers without a prompt when this visit already allowed or refused it, and rejects when a tap is needed.
  const request = useCallback(async (): Promise<CompassStatus> => {
    const api = permissionApi();
    if (!api) return "none";
    if (!api.requestPermission) return "on";
    return api.requestPermission().then((r) => (r === "granted" ? "on" : "denied"), () => "ask" as const);
  }, []);

  const [allowed, setAllowed] = useState(false);
  const settle = useCallback((s: CompassStatus) => {
    if (s === "on") setAllowed(true);
    else setStatus(s);
  }, []);
  const enabled = bearing !== null;
  useEffect(() => {
    if (enabled) void request().then(settle);
  }, [enabled, request, settle]);

  useEffect(() => {
    if (!allowed || bearing === null) return;
    let heading: number | null = null;
    let shown = 0;
    let at = 0;
    let facing = false;
    const noSensor = window.setTimeout(() => setStatus("none"), NO_SENSOR_MS);
    const onReading = (event: Event) => {
      const e = event as unknown as OrientationReading;
      const raw = compassHeading(e, screenAngle());
      if (raw === null) {
        if ((e.webkitCompassAccuracy ?? 0) < 0) {
          window.clearTimeout(noSensor);
          setStatus("calibrate");
        }
        return;
      }
      window.clearTimeout(noSensor);
      setStatus("on");
      const now = performance.now();
      heading = heading === null ? raw : heading + angleDelta(raw, heading) * (1 - Math.exp(-(now - at) / SMOOTH_MS));
      const first = at === 0;
      at = now;
      const was = facing;
      facing = Math.abs(angleDelta(bearing, heading)) <= (was ? FACE_OFF : FACE_ON);
      if (facing && !was) facingCallback.current();
      if (!first && facing === was && Math.abs(heading - shown) < 0.3) return;
      shown = heading;
      setReading({ heading, facing, poor: (e.webkitCompassAccuracy ?? 0) > 20 });
    };
    // Android's plain event is relative to wherever the phone was; only the absolute one knows north.
    const type = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(type, onReading);
    return () => {
      window.clearTimeout(noSensor);
      window.removeEventListener(type, onReading);
    };
  }, [allowed, bearing]);

  return { status, reading: status === "on" ? reading : null, enable: () => void request().then(settle) };
}
