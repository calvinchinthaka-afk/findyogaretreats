"use client";
import { photo } from "@/lib/photo.ts";
import { useState } from "react";
import { findTeachers, setRetreatTeacher } from "@/app/actions/teachers";
import type { TeamTeacher } from "@/lib/team-teachers";

/** Tick who teaches on this retreat. Each tick saves by itself, so it sits outside the page form. */
export function TeacherLinks({ retreatId, initial }: { retreatId: string; initial: TeamTeacher[] }) {
  const [list, setList] = useState(initial);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<TeamTeacher[] | null>(null);
  const LOST = "We couldn’t reach the site. Check your connection and try again.";

  async function set(t: TeamTeacher, on: boolean) {
    setBusy(t.id); setMsg(null);
    const res = await setRetreatTeacher(retreatId, t.id, on).catch(() => ({ ok: false as const, error: LOST }));
    setBusy("");
    if (!res.ok) { setMsg({ ok: false, text: res.error }); return; }
    setList((now) => (now.some((x) => x.id === t.id) ? now.map((x) => (x.id === t.id ? { ...x, status: res.status } : x)).filter((x) => x.mine || x.status) : [...now, { ...t, status: res.status }]));
    setFound((f) => { const left = f?.filter((x) => x.id !== t.id) ?? []; return left.length ? left : null; });
    setMsg({ ok: true, text: res.status === "accepted" ? `${t.name} is on this retreat.` : res.status === "invited" ? `We’ve asked ${t.name}. They show on your page once they say yes.` : `${t.name} is no longer on this retreat.` });
  }
  async function search() {
    setBusy("search"); setMsg(null);
    try { setFound((await findTeachers(q)).filter((t) => !list.some((x) => x.id === t.id))); } catch { setMsg({ ok: false, text: LOST }); }
    setBusy("");
  }
  const Who = ({ t }: { t: TeamTeacher }) => <>{t.photo ? <img {...photo(t.photo, "48px", "1:1")} alt="" loading="lazy" /> : <span className="av" aria-hidden="true">{t.name.charAt(0)}</span>}<span><b>{t.name}</b>{t.place && <small>{t.place}</small>}</span></>;
  return (
    <section className="teacher-links" aria-labelledby="linkTeachers">
      <h2 id="linkTeachers">Who teaches this retreat?</h2>
      <p className="muted">Tick a teacher to link their page to this retreat, and this retreat to their page. This saves straight away.</p>
      {list.length > 0 ? <ul className="link-people">{list.map((t) => (
        <li key={t.id}><label className="check"><input type="checkbox" checked={!!t.status} disabled={busy === t.id} onChange={(e) => void set(t, e.target.checked)} /><Who t={t} /></label>
          {t.status === "invited" && <span className="badge amber">Waiting for their yes</span>}
          <a className="small" href={`/teachers/${t.slug}`} target="_blank" aria-label={`See ${t.name}’s page`}>See page</a></li>))}</ul>
        : <p className="notice">You have no teacher pages yet. <a href="/host/profile#teacher-page">Make your own</a>, or <a href="/host/teachers?new=1">add a teacher who works with you</a>.</p>}
      <div className="row"><a className="btn btn-outline btn-sm" href="/host/teachers?new=1">Add a teacher’s page</a></div>
      <details className="invite"><summary>Invite a teacher who already has a page here</summary>
        <div className="row"><div className="fld"><label htmlFor="findTeacher">Their name, or the address of their page</label><input id="findTeacher" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} /></div>
          <button type="button" className="btn btn-outline" disabled={busy === "search" || q.trim().length < 2} onClick={search}>{busy === "search" ? "Looking…" : "Find"}</button></div>
        {found && (found.length ? <ul className="link-people">{found.map((t) => <li key={t.id}><span className="who"><Who t={t} /></span><button type="button" className="btn btn-dark btn-sm" disabled={busy === t.id} onClick={() => void set(t, true)}>Invite</button></li>)}</ul>
          : <p className="small muted" role="status">No other teachers found. Check the spelling, or add a page for them.</p>)}
      </details>
      <p className={msg ? `notice${msg.ok ? "" : " error"}` : "visually-hidden"} role="status">{msg?.text}</p>
    </section>
  );
}
