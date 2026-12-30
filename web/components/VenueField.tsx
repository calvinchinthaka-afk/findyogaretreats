"use client";
import { useState } from "react";
import { addVenue } from "@/app/actions/host";
import { matching, SuggestBox } from "./Suggest";

type V = { id: string; name: string };
/** Choose a saved venue, or type a new name and add it without leaving the form. */
export function VenueField({ venues, initial, town, country }: { venues: V[]; initial: string | null; town: string; country: string }) {
  const [list, setList] = useState(venues);
  const [picked, setPicked] = useState<V | null>(venues.find((v) => v.id === initial) ?? null);
  const [text, setText] = useState(picked?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const typed = text.trim();
  const known = list.find((v) => v.name.trim().toLowerCase() === typed.toLowerCase());
  const isNew = typed.length > 1 && !known;
  const choose = (v: V) => { setPicked(v); setText(v.name); setErr(""); };
  async function add() {
    if (!country.trim()) { setErr("Add the country below first, then add the venue."); return; }
    setBusy(true); setErr("");
    try {
      const f = new FormData();
      f.set("name", typed); f.set("country", country); f.set("region", town);
      const res = await addVenue(f);
      if (res.ok) { setList((all) => (all.some((x) => x.id === res.venue.id) ? all : [...all, res.venue])); choose(res.venue); } else setErr(res.error);
    } catch { setErr("We couldn’t reach the site. Check your connection and try again."); }
    setBusy(false);
  }
  const options = matching(list.map((v) => v.name), picked?.name === text ? "" : text).map((n) => ({ key: n, text: n }));
  if (isNew && !busy) options.push({ key: "+new", text: `Add “${typed}” as a new venue` });
  return (
    <div className="fld"><label htmlFor="venue">Venue</label>
      <input type="hidden" name="venue_id" value={picked?.id ?? ""} />
      <SuggestBox id="venue" value={text} maxLength={120} placeholder="Type the venue’s name" aria-describedby="venue-hint" options={options}
        onPick={(n) => { if (n === "+new") { void add(); return; } const v = list.find((x) => x.name === n); if (v) choose(v); }} onChange={(x) => { setText(x); setErr(""); setPicked(list.find((v) => v.name.trim().toLowerCase() === x.trim().toLowerCase()) ?? null); }} />
      {isNew && <button type="button" className="btn btn-outline btn-sm mt-1" style={{ justifySelf: "start" }} disabled={busy} onClick={add}>{busy ? "Adding…" : `Add “${typed}” as a new venue`}</button>}
      <span className="hint" id="venue-hint">{isNew ? "Not saved yet. Press the button to add it. " : ""}Add rooms, wi-fi and house rules under <a href="/host/venues">Venues &amp; rooms</a>.</span>
      {err && <p className="notice error" role="alert">{err}</p>}
    </div>
  );
}
