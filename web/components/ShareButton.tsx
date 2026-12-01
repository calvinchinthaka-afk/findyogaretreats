"use client";
import { useState } from "react";

/** Share a page: the phone's share sheet where there is one, otherwise copy the link. */
export function ShareButton({ url, title, className = "btn btn-outline btn-sm", label = "Share" }: { url: string; title: string; className?: string; label?: string }) {
  const [done, setDone] = useState("");
  async function share() {
    const full = url.startsWith("http") ? url : `${location.origin}${url}`;
    try {
      if (navigator.share) { await navigator.share({ title, url: full }); return; }
      await navigator.clipboard.writeText(full);
      setDone("Link copied"); setTimeout(() => setDone(""), 2000);
    } catch { /* closed the share sheet */ }
  }
  return <button type="button" className={className} onClick={share}>{done || label}</button>;
}
