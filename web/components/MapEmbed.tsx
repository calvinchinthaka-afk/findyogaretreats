"use client";
import { useState } from "react";

/** Google map of the area. It only loads when someone asks for it, so nothing is sent to Google before that. */
export function MapEmbed({ query, label }: { query: string; label: string }) {
  const [show, setShow] = useState(false);
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=11&output=embed`;
  return (
    <div className="map-box">
      {show ? <iframe title={`Map of ${label}`} src={src} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        : <button type="button" className="map-cover" onClick={() => setShow(true)}><span>📍 Show {label} on the map</span><small>Loads Google Maps</small></button>}
    </div>
  );
}
