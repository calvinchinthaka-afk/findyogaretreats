"use client";
import { useState } from "react";
import { F, PhotoField } from "./EditorParts";
import type { ProgramDay } from "@/lib/retreat-details";

type Day = { key: number; title: string; items: string; photo: string };
const MAX = 60;
let next = 0;
const blank = (): Day => ({ key: ++next, title: "", items: "", photo: "" });
const has = (d: Day) => !!(d.title || d.items.trim() || d.photo);
/** "Day 3: Hike" keeps the right number when days before it are added or removed. */
const renumber = (d: Day, i: number): Day => (/^Day \d+/i.test(d.title) ? { ...d, title: d.title.replace(/^Day \d+/i, `Day ${i + 1}`) } : d);

/** Saved days go back to the day in their title, so an empty day in between keeps its place. */
function load(saved: ProgramDay[]): Day[] {
  const out: Day[] = [];
  for (const p of saved) {
    const n = Number(p.title.match(/^Day (\d+)/i)?.[1] ?? 0);
    while (out.length < MAX && n > out.length + 1 && n <= MAX) out.push(blank());
    out.push({ ...blank(), title: p.title === `Day ${out.length + 1}` ? "" : p.title, items: p.items.join("\n"), photo: p.photo ?? "" });
  }
  return out;
}

/** One card for each day. Starts with as many as the retreat is long; the host can add and remove days. */
export function Programme({ initial, days, setDays, same }: { initial: ProgramDay[]; days: number; setDays: (v: string) => void; same: boolean }) {
  const [rows, setRows] = useState<Day[]>(() => { const r = load(initial); while (r.length < (same ? 1 : days)) r.push(blank()); return r; });
  const [asked, setAsked] = useState(-1);
  const [seen, setSeen] = useState(`${days}${same}`);
  // A longer or shorter retreat adds or takes away empty days at the end. Days with words in them always stay.
  if (seen !== `${days}${same}`) {
    setSeen(`${days}${same}`);
    if (!same) setRows((all) => { const r = [...all]; while (r.length < days) r.push(blank()); while (r.length > days && !has(r[r.length - 1])) r.pop(); return r; });
  }
  const set = (i: number, v: Partial<Day>) => setRows((all) => all.map((x, j) => (j === i ? { ...x, ...v } : x)));
  const remove = (i: number) => { setRows((all) => (all.length > 1 ? all.filter((_, j) => j !== i) : [blank()]).map(renumber)); setAsked(-1); };
  const shown = same ? rows.filter((d, i) => i === 0 || has(d)) : rows;
  return (
    <div className="stack">
      {shown.map((r, i) => {
        const at = rows.indexOf(r);
        const name = same && i === 0 ? "Every day" : `Day ${i + 1}`;
        return (
          <details key={r.key} className="day-card" open={i === 0 || undefined}>
            <summary>{name}{r.title && r.title !== name ? `: ${r.title.replace(/^Day \d+\s*[:-]?\s*/i, "")}` : ""}<small>{r.items.trim() ? `${r.items.trim().split("\n").length} on the plan` : "Empty"}</small></summary>
            <div className="stack mt-1">
              <F label="Title"><input name="day_title" maxLength={120} value={r.title} onChange={(e) => set(at, { title: e.target.value })} placeholder={same ? "A day with us" : i === 0 ? "Day 1: Arrive and settle" : `Day ${i + 1}`} /></F>
              <F label="What happens" hint="One thing per line."><textarea name="day_items" rows={5} value={r.items} onChange={(e) => set(at, { items: e.target.value })} placeholder={"7:00 Morning yoga\n9:00 Breakfast\n17:00 Yin class"} /></F>
              <input type="hidden" name="day_photo" value={r.photo} />
              <PhotoField label="Photo for this day (optional)" max={1} minPx={800} folder="programme" value={r.photo ? [r.photo] : []} onChange={(v) => set(at, { photo: v[0] ?? "" })} />
              <div className="row">
                {i > 0 && !r.items.trim() && shown[i - 1].items.trim() && <button type="button" className="btn btn-outline btn-sm" onClick={() => set(at, { items: shown[i - 1].items })}>Copy the day before</button>}
                {shown.length > 1 && (asked === r.key
                  ? <><button type="button" className="btn btn-dark btn-sm" onClick={() => remove(at)}>Yes, remove {name}</button><button type="button" className="btn btn-outline btn-sm" onClick={() => setAsked(-1)}>Keep it</button></>
                  : <button type="button" className="btn btn-outline btn-sm" onClick={() => (has(r) ? setAsked(r.key) : remove(at))}>Remove {name}</button>)}
              </div>
            </div>
          </details>
        );
      })}
      {!same && rows.length < MAX && <button type="button" className="btn btn-outline btn-sm" style={{ justifySelf: "start" }} onClick={() => setRows((all) => [...all, blank()])}>+ Add a day</button>}
      {!same && rows.length !== days && <p className="notice" role="status">Your programme has {rows.length} day{rows.length === 1 ? "" : "s"}, but the retreat is set to {days}. <button type="button" className="link-btn" onClick={() => setDays(String(rows.length))}>Make the retreat {rows.length} day{rows.length === 1 ? "" : "s"}</button></p>}
    </div>
  );
}
