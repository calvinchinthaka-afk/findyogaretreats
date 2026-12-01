"use client";
import { useState } from "react";

/** "Write with Emily" under a text box: drafts it from a few notes, or rewrites what's there. */
export function WriteWithEmily({ target, field, hint }: { target: string; field: string; hint?: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function run() {
    const el = document.getElementById(target) as HTMLTextAreaElement | null;
    if (!el) return;
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/emily/write", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ field, text: el.value, hint }) });
      const data = await res.json();
      if (!res.ok || !data.text) { setMsg(data.error ?? "Emily couldn’t write that just now."); return; }
      el.value = data.text;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      setMsg("Done. Edit it as you like, then Save.");
    } catch { setMsg("Emily couldn’t write that just now."); } finally { setBusy(false); }
  }
  return (
    <span className="write-emily">
      <button type="button" className="btn btn-ghost btn-sm" onClick={run} disabled={busy}>{busy ? "Emily is writing…" : "✨ Write or improve with Emily"}</button>
      {msg && <span className="hint">{msg}</span>}
    </span>
  );
}
