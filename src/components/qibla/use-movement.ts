"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { movementHeading, type Fix } from "@/lib/qibla";

/** Someone who stopped may have turned round since: the last direction no longer counts. */
const STALE_MS = 25_000;

/**
 * The device's own position and, while it moves, the way it is going. For computers and phones without a compass:
 * nothing can tell which way a laptop on a desk faces. Nothing is asked before `start`; `onFound` gets the place once for
 * each `start`.
 */
export function useMovement(onFound: (place: { lat: number; lng: number }) => void) {
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const [place, setPlace] = useState<{ lat: number; lng: number } | null>(null);
  const [heading, setHeading] = useState<number | null>(null);

  const found = useRef(onFound);
  const asked = useRef(false);
  useEffect(() => {
    found.current = onFound;
  }, [onFound]);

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
        if (asked.current) {
          asked.current = false;
          found.current({ lat: to.lat, lng: to.lng });
        }
        // A better position replaces a rough one, or someone standing still seems to move.
        if (!from || next !== null || to.accuracy < from.accuracy) from = to;
        if (next === null) return;
        setHeading(next);
        window.clearTimeout(stale);
        stale = window.setTimeout(() => setHeading(null), STALE_MS);
      },
      (e) => {
        // A lost signal comes back by itself; a refusal does not.
        if (from && e.code !== e.PERMISSION_DENIED) return;
        setFailed(true);
        setOn(false);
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
    if (on && place) return found.current(place);
    asked.current = true;
    setOn(true);
  }, [on, place]);
  return { on, failed, place, heading, start };
}
