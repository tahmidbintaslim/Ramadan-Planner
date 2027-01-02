"use client";

import { useCallback, useEffect, useState } from "react";
import { movementHeading, type Fix } from "@/lib/qibla";

/** Someone who stopped may have turned round since: the last direction no longer counts. */
const STALE_MS = 10_000;

/**
 * The device's own position and, while it moves, the way it is going. For computers and phones without a compass:
 * nothing can tell which way a laptop on a desk faces. Nothing is asked before `start`.
 */
export function useMovement() {
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [place, setPlace] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState<number | null>(null);

  useEffect(() => {
    if (!on) return;
    let from: Fix | null = null;
    let stale = 0;
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const to: Fix = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, heading: coords.heading, speed: coords.speed };
        setFailed(false);
        setPlace({ lat: to.lat, lng: to.lng });
        const next = from ? movementHeading(from, to) : null;
        if (!from || next !== null) from = to;
        if (next === null) return;
        setHeading(next);
        window.clearTimeout(stale);
        stale = window.setTimeout(() => setHeading(null), STALE_MS);
      },
      (e) => {
        // A lost signal comes back by itself; a refusal does not.
        if (from && e.code !== e.PERMISSION_DENIED) return;
        setFailed(true);
        if (e.code === e.PERMISSION_DENIED) setOn(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      window.clearTimeout(stale);
      setHeading(null);
    };
  }, [on]);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) return setFailed(true);
    setFailed(false);
    setOn(true);
  }, []);
  return { on, failed, place, heading, start };
}
