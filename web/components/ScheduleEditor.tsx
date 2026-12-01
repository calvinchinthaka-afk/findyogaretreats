"use client";
import { useState } from "react";
import { TEMPLATES } from "@/lib/schedule.ts";
import type { ScheduleDay, ScheduleItem } from "@/lib/types";

/** Drag items to reorder within or between days. Saved as JSON in the hidden `days` field. */
export function ScheduleEditor({ initial, welcome, template }: { initial: ScheduleDay[]; welcome: string; template: string }) {
  const [days, setDays] = useState(initial);
  const [drag, setDrag] = useState<{ d: number; i: number } | null>(null);
  const setItem = (d: number, i: number, patch: Partial<ScheduleItem>) => setDays(days.map((day, x) => (x !== d ? day : { ...day, items: day.items.map((it, y) => (y === i ? { ...it, ...patch } : it)) })));
  function drop(d: number, i: number) {
    if (!drag) return;
    const next = days.map((x) => ({ ...x, items: [...x.items] }));
    const [moved] = next[drag.d].items.splice(drag.i, 1);
    next[d].items.splice(i, 0, moved);
    setDays(next); setDrag(null);
  }
  return (
    <div className="stack">
      <input type="hidden" name="days" value={JSON.stringify(days)} />
      <div className="form-grid">
        <div className="fld"><label htmlFor="tpl">Template</label><select id="tpl" name="template" defaultValue={template}>{Object.entries(TEMPLATES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></div>
      </div>
      <div className="fld"><label htmlFor="wel">Welcome note</label><textarea id="wel" name="welcome_note" defaultValue={welcome} placeholder="A few warm words for your guests" /></div>
      {days.map((day, d) => (
        <div key={d} className="panel sched-edit-day" onDragOver={(e) => e.preventDefault()} onDrop={() => drop(d, day.items.length)}>
          <input className="input sched-day-title" value={day.title} onChange={(e) => setDays(days.map((x, k) => (k === d ? { ...x, title: e.target.value } : x)))} />
          {day.items.map((it, i) => (
            <div key={i} className="sched-edit-item" draggable onDragStart={() => setDrag({ d, i })} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.stopPropagation(); drop(d, i); }}>
              <span className="grip" aria-hidden="true">⠿</span>
              <input className="input" type="time" value={it.time} onChange={(e) => setItem(d, i, { time: e.target.value })} />
              <input className="input" value={it.title} onChange={(e) => setItem(d, i, { title: e.target.value })} />
              <select className="input" value={it.kind} onChange={(e) => setItem(d, i, { kind: e.target.value as ScheduleItem["kind"] })}>
                <option value="yoga">Yoga</option><option value="meal">Meal</option><option value="activity">Activity</option><option value="free">Free time</option><option value="travel">Travel</option></select>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Remove" onClick={() => setDays(days.map((x, k) => (k === d ? { ...x, items: x.items.filter((_, y) => y !== i) } : x)))}>✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setDays(days.map((x, k) => (k === d ? { ...x, items: [...x.items, { time: "12:00", title: "", kind: "activity" }] } : x)))}>+ Add to this day</button>
        </div>
      ))}
    </div>
  );
}
