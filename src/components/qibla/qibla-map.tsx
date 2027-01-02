"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTranslations } from "@/i18n/use-intl";
import { qiblaPath } from "@/lib/qibla";

/** The whole town, so the map asks for no more detail than the saved place has; someone zooms in to their own street. */
const START_ZOOM = 12;
const OWN_PLACE_ZOOM = 17;

interface Place {
  lat: number;
  lng: number;
}

/**
 * A map with north at the top and the way to the Kaaba from its middle: move it until your home is in the middle. Loaded
 * only when shown (leaflet). Without a connection the line is still drawn, on an empty map.
 */
export function QiblaMap({ start, own, heading, onCentre }: { start: Place; own: Place | null; heading: number | null; onCentre: (place: Place) => void }) {
  const t = useTranslations("qibla");
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const centred = useRef(onCentre);
  useEffect(() => {
    centred.current = onCentre;
  }, [onCentre]);

  const { lat, lng } = start;
  useEffect(() => {
    const m = L.map(box.current!, { center: [lat, lng], zoom: START_ZOOM, minZoom: 2, zoomControl: false, scrollWheelZoom: false });
    map.current = m;
    m.attributionControl.setPrefix(false);
    L.control.zoom({ position: "topright", zoomInTitle: t("zoomIn"), zoomOutTitle: t("zoomOut") }).addTo(m);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    const lines = ["stroke-white", "stroke-[#0B5D50]"].map((className, i) => L.polyline([], { className, weight: i ? 5 : 9, interactive: false }).addTo(m));
    const draw = () => {
      const c = m.getCenter();
      const path = qiblaPath(c.lat, c.lng);
      lines.forEach((line) => line.setLatLngs(path));
    };
    draw();
    m.on("move", draw);
    m.on("moveend", () => {
      const c = m.getCenter().wrap();
      centred.current({ lat: c.lat, lng: c.lng });
    });
    // The wheel scrolls the page until someone is using the map.
    m.on("focus", () => m.scrollWheelZoom.enable());
    m.on("blur", () => m.scrollWheelZoom.disable());
    return () => {
      map.current = null;
      m.remove();
    };
  }, [lat, lng, t]);

  useEffect(() => {
    if (own) map.current?.setView([own.lat, own.lng], Math.max(map.current.getZoom(), OWN_PLACE_ZOOM));
  }, [own]);

  return (
    <div className="relative isolate w-full overflow-hidden rounded-rp-md border border-rp-rule" data-testid="qibla-map">
      <div
        ref={box}
        role="application"
        aria-label={t("mapLabel")}
        className="h-[min(52dvh,420px)] min-h-[280px] w-full bg-[#dfe7e4]! font-[inherit]! outline-none focus-visible:ring-2 focus-visible:ring-rp-focus focus-visible:ring-inset [&_.leaflet-bar_a]:size-11! [&_.leaflet-bar_a]:leading-[44px]! [&_.leaflet-bar_a]:text-[#10302B]!"
      />
      {/* The middle of the map; with a direction of movement, an arrow that points the way you go. */}
      <svg viewBox="-20 -20 40 40" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-[500] size-10 -translate-1/2" style={{ rotate: `${heading ?? 0}deg` }}>
        {heading === null ? <circle r="8" fill="#0B5D50" stroke="#fff" strokeWidth="4" /> : <path d="M0 -15 L11 12 L0 6 L-11 12 Z" fill="#0B5D50" stroke="#fff" strokeWidth="3" strokeLinejoin="round" />}
      </svg>
    </div>
  );
}
