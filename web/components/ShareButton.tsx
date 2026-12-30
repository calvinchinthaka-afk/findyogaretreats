"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";

/**
 * Share a page. Phones and tablets get their own share sheet. Computers get a small menu: copy, WhatsApp, email,
 * Facebook, Pinterest. These are plain links, so nothing is sent to those companies unless someone picks one.
 */
export function ShareButton({ url, title, image, className = "btn btn-outline btn-sm", label = "Share", icon }: { url: string; title: string; image?: string | null; className?: string; label?: string; icon?: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [full, setFull] = useState(url);
  const box = useRef<HTMLSpanElement>(null), btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => { setFull(url.startsWith("http") ? url : `${location.origin}${url}`); }, [url]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("click", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  async function press() {
    if (open) { setOpen(false); return; }
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title, url: full }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    setOpen(true);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(full); setNote("Link copied"); } catch { setNote("Couldn’t copy. Select the link above."); }
    setTimeout(() => setNote(""), 2500);
  }
  const u = encodeURIComponent(full), t = encodeURIComponent(title);
  return (
    <span className="share" ref={box}>
      <button type="button" ref={btn} className={className} onClick={press} aria-expanded={open} aria-controls={open ? id : undefined}>{icon && <Icon name="share" />}<span>{label}</span></button>
      {open && (
        <span className="share-pop" id={id} role="group" aria-label={`Share ${title}`}>
          <input className="input" readOnly value={full} aria-label="Link to this page" onFocus={(e) => e.target.select()} />
          <button type="button" onClick={copy}><Icon name="check" /> <span role="status">{note || "Copy link"}</span></button>
          <a href={`https://wa.me/?text=${t}%20${u}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" /> WhatsApp</a>
          <a href={`mailto:?subject=${t}&body=${t}%0A${u}`}><Icon name="mail" /> Email</a>
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer"><Icon name="fb" /> Facebook</a>
          {image && <a href={`https://www.pinterest.com/pin/create/button/?url=${u}&media=${encodeURIComponent(image)}&description=${t}`} target="_blank" rel="noopener noreferrer"><Icon name="pinterest" /> Pinterest</a>}
        </span>
      )}
    </span>
  );
}
