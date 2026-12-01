"use client";
import { useEffect, useState } from "react";
import { Emily } from "./Emily";
import type { EmilyContext } from "@/lib/emily";

const SETS: Record<string, string[]> = {
  retreat: ["What rooms are there?", "What food is included?", "When are the next dates?", "What if I need to cancel?"],
  host: ["When do I get paid?", "How do I add new dates?", "What are the free courses?", "How do I get more bookings?"],
  account: ["How do I message my host?", "Can I change my dates?", "What if I need to cancel?", "Find me another retreat"],
  moderate: ["What do we check before a listing goes live?", "How do refunds work?", "How do payouts work?", "What insurance do hosts need?"],
  site: ["A beginner retreat in Portugal", "Yin teacher who speaks Spanish", "Something in Bali under £1,500", "How does booking work?"],
};

/** "Ask Emily" button on every page; opens Emily in a side panel. Hidden where Emily is already on the page. */
export function EmilyLauncher() {
  const [open, setOpen] = useState(false);
  const [ctx, setCtx] = useState<EmilyContext>({ area: "site" });
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const p = location.pathname;
    const m = p.match(/^\/retreats\/([a-z0-9-]+)/);
    setCtx(m ? { area: "retreat", retreat: m[1] } : p.startsWith("/host") && !p.startsWith("/hosts") ? { area: "host" } : p.startsWith("/moderate") ? { area: "moderate" } : /^\/(account|messages|wishlist)/.test(p) ? { area: "account" } : { area: "site" });
    setHidden(!!document.querySelector(".emily-section"));
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", esc); return () => removeEventListener("keydown", esc);
  }, []);
  if (hidden) return null;
  const area = ctx.area ?? "site";
  return (
    <>
      <button type="button" className={`emily-fab${open ? " open" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="emilyPanel">
        <span className="emily-av" aria-hidden="true">E</span><span>{open ? "Close" : "Ask Emily"}</span>
      </button>
      {open && (
        <div className="emily-panel" id="emilyPanel" role="dialog" aria-label="Ask Emily">
          <div className="emily-panel-head"><span className="emily-av" aria-hidden="true">E</span><div><b>Emily</b><small>Your digital yogi</small></div>
            <button type="button" className="emily-btn" onClick={() => setOpen(false)} aria-label="Close Emily">✕</button></div>
          <Emily context={ctx} suggestions={SETS[area]} placeholder={area === "retreat" ? "Ask about this retreat: rooms, food, dates…" : area === "host" ? "Ask Emily about hosting…" : undefined} />
        </div>
      )}
    </>
  );
}
