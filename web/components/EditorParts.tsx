"use client";
import { cloneElement, createContext, useContext, useId, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { BEDS, MEALS, ROOM_FEATURES, ROOM_IDEAS, ROOM_KINDS } from "@/lib/retreat-details";
import { matching, SuggestBox } from "./Suggest";
import { AIRPORTS, findAirports } from "@/lib/airports";
import { MAX_PHOTOS } from "@/lib/retreat-form";
import { WEEKDAYS, type BookingOptions, type OpenCalendar } from "@/lib/booking-options";

/** Who is uploading, which retreat it is for (its photos share one folder), and photos they already have here that can be used again. */
export const PhotoContext = createContext<{ userId: string; gallery: string[]; retreat?: string }>({ userId: "", gallery: [] });

/** A label tied to its field, with an optional hint that screen readers read too. */
export function F({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactElement<{ id?: string; "aria-describedby"?: string }> }) {
  const auto = useId();
  const id = children.props.id ?? auto;
  return <div className="fld"><label htmlFor={id}>{label}</label>{cloneElement(children, { id, "aria-describedby": hint ? `${id}-hint` : undefined })}{hint && <span className="hint" id={`${id}-hint`}>{hint}</span>}</div>;
}

type Add<T> = (row: T) => void;
/** Generic repeating rows. `render` draws one row's fields (names must be arrays like date_start). `ideas` are one-tap rows. */
export function Rows<T extends object>({ initial, blank, render, add, ideas, ideasLabel, top }: {
  initial: T[]; blank: T | ((rows: T[]) => T); render: (row: T, set: (k: keyof T, v: string) => void) => React.ReactNode; add: string;
  ideas?: { label: string; row: T }[]; ideasLabel?: string; top?: (add: Add<T>, rows: T[]) => React.ReactNode;
}) {
  const fresh = (rows: T[]) => (typeof blank === "function" ? blank(rows) : { ...blank });
  const [rows, setRows] = useState<T[]>(() => (initial.length ? initial : [fresh([])]));
  // A ready-made row takes the place of an untouched empty one.
  const put: Add<T> = (row) => setRows((all) => [...all.filter((x) => JSON.stringify(x) !== JSON.stringify(fresh([]))), row]);
  const left = (ideas ?? []).filter((x) => !rows.some((r) => Object.values(r)[0] === Object.values(x.row)[0]));
  return (
    <div className="editor-rows">
      {top?.(put, rows)}
      {left.length > 0 && <div className="idea-chips"><span className="hint">{ideasLabel}</span>{left.map((x) => <button key={x.label} type="button" className="chip" onClick={() => put({ ...x.row })}>+ {x.label}</button>)}</div>}
      {rows.map((r, i) => (
        <div key={i} className="editor-row">
          {render(r, (k, val) => setRows((all) => all.map((x, j) => (j === i ? { ...x, [k]: val } : x))))}
          <button type="button" className="btn btn-outline" onClick={() => setRows((all) => all.filter((_, j) => j !== i))} aria-label={`Remove row ${i + 1}`}>✕</button>
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-sm" style={{ justifySelf: "start" }} onClick={() => setRows((all) => [...all, fresh(all)])}>+ {add}</button>
    </div>
  );
}

/** One idea per line, with tap-to-add suggestions. */
export function ListArea({ id, label, value, ideas, hint, placeholder }: { id: string; label: string; value: string[]; ideas: string[]; hint?: string; placeholder?: string }) {
  const [text, setText] = useState(value.join("\n"));
  const lines = text.split("\n").map((x) => x.trim().toLowerCase());
  const left = ideas.filter((x) => !lines.includes(x.toLowerCase()));
  return (
    <div className="fld">
      <label htmlFor={id}>{label}</label>
      {left.length > 0 && <div className="idea-chips">{left.map((x) => <button key={x} type="button" className="chip" onClick={() => setText((t) => (t.trim() ? `${t.replace(/\s+$/, "")}\n${x}` : x))}>+ {x}</button>)}</div>}
      <textarea id={id} name={id} rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      <span className="hint">One per line. {hint}</span>
    </div>
  );
}

const money0 = (v: string) => Number(v) > 0;
type DateRow = { id: string; start: string; end: string; capacity: string; price: string; deposit: string; status: string; booked: string; early: string; until: string; by: string };
const addDay = (d: string, n: number) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

export function DatesEditor({ initial, days }: { initial: DateRow[]; days: number }) {
  // A new date starts with the last one's price, deposit and places.
  const blank = (rows: DateRow[]): DateRow => { const l = rows[rows.length - 1]; return { id: "", start: "", end: "", capacity: l?.capacity ?? "12", price: l?.price ?? "", deposit: l?.deposit ?? "", status: "open", booked: "0", early: "", until: "", by: "" }; };
  return <Rows initial={initial} add="Add a date" blank={blank} render={(r, set) => (
    <div className="room-edit">
      <input type="hidden" name="date_id" value={r.id} />
      <div className="form-grid tight">
        <F label="Starts"><input name="date_start" type="date" value={r.start} onChange={(e) => { set("start", e.target.value); if (e.target.value && (!r.end || r.end < e.target.value)) set("end", addDay(e.target.value, Math.max(0, days - 1))); }} /></F>
        <F label="Ends"><input name="date_end" type="date" value={r.end} min={r.start || undefined} onChange={(e) => set("end", e.target.value)} /></F>
        <F label="Places" hint={r.booked !== "0" ? `${r.booked} booked` : undefined}><input name="date_capacity" type="number" inputMode="numeric" min={0} value={r.capacity} onChange={(e) => set("capacity", e.target.value)} /></F>
        <F label="Price per person (£)"><input name="date_price" type="number" inputMode="decimal" min={1} step="any" value={r.price} onChange={(e) => set("price", e.target.value)} /></F>
        <F label="Deposit per person (£)"><input name="date_deposit" type="number" inputMode="decimal" min={1} step="any" value={r.deposit} onChange={(e) => set("deposit", e.target.value)} /></F>
        <F label="Status"><select name="date_status" value={r.status} onChange={(e) => set("status", e.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select></F>
      </div>
      <details open={!!(r.early || r.by) || undefined}><summary>Early bird price and last day to book (optional)</summary>
        <div className="form-grid tight mt-1">
          <F label="Early bird price (£)" hint={money0(r.early) && money0(r.price) && Number(r.early) < Number(r.price) ? `Guests save £${Math.round((Number(r.price) - Number(r.early)) * 100) / 100} each` : "Per person"}><input name="date_early_price" type="number" inputMode="decimal" min={0} step="any" value={r.early} onChange={(e) => set("early", e.target.value)} /></F>
          <F label="Early bird ends after"><input name="date_early_until" type="date" value={r.until} max={r.start || undefined} onChange={(e) => set("until", e.target.value)} /></F>
          <F label="Last day to book"><input name="date_book_by" type="date" value={r.by} max={r.start || undefined} onChange={(e) => set("by", e.target.value)} /></F>
        </div>
      </details>
    </div>
  )} />;
}

/** Guests can arrive all year on the days the host picks. */
export function OpenCalendarEditor({ open, days }: { open?: OpenCalendar; days: number }) {
  const [on, setOn] = useState(!!open?.on);
  const gbp = (p?: number) => (p ? String(p / 100) : "");
  return (
    <div className="stack">
      <label className="check"><input type="checkbox" name="open_on" checked={on} onChange={(e) => setOn(e.target.checked)} /> Guests can arrive all year</label>
      <div className="stack" hidden={!on}>
        <div className="fld"><span className="lbl">Arrival days</span><div className="check-grid">{[1, 2, 3, 4, 5, 6, 0].map((n) => <label key={n}><input type="checkbox" name="open_weekday" value={n} defaultChecked={open?.weekdays.includes(n)} /> {WEEKDAYS[n]}</label>)}</div>
          <span className="hint">Each stay is {days} day{days === 1 ? "" : "s"}, as set in Basics.</span></div>
        <div className="form-grid">
          <F label="First arrival day"><input name="open_from" type="date" defaultValue={open?.from ?? ""} /></F>
          <F label="Last arrival day (optional)" hint="Leave empty to keep the next 12 months on sale."><input name="open_until" type="date" defaultValue={open?.until ?? ""} /></F>
          <F label="Price per person (£)"><input name="open_price" type="number" inputMode="decimal" min={0} step="any" defaultValue={gbp(open?.price_pence)} /></F>
          <F label="Deposit per person (£)"><input name="open_deposit" type="number" inputMode="decimal" min={0} step="any" defaultValue={gbp(open?.deposit_pence)} /></F>
          <F label="Most guests at once" hint="Counted across everyone staying on the same night."><input name="open_places" type="number" inputMode="numeric" min={1} max={200} defaultValue={open?.places || ""} /></F>
        </div>
        <fieldset className="det-group"><legend>Early bird (optional)</legend><div className="form-grid">
          <F label="Days before arrival"><input name="open_early_days" type="number" inputMode="numeric" min={0} max={365} defaultValue={open?.early_days ?? ""} placeholder="60" /></F>
          <F label="Amount off per person (£)"><input name="open_early_off" type="number" inputMode="decimal" min={0} step="any" defaultValue={gbp(open?.early_off_pence)} /></F>
        </div></fieldset>
        <fieldset className="det-group"><legend>Seasons with a different price (optional)</legend>
          <Rows initial={(open?.seasons ?? []).map((x) => ({ name: x.name ?? "", from: x.from, to: x.to, price: gbp(x.price_pence) }))} add="Add a season" blank={{ name: "", from: "", to: "", price: "" }} render={(r, set) => (<>
            <F label="Name"><input name="season_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Summer" /></F>
            <F label="From"><input name="season_from" type="date" value={r.from} onChange={(e) => set("from", e.target.value)} /></F>
            <F label="To"><input name="season_to" type="date" value={r.to} onChange={(e) => set("to", e.target.value)} /></F>
            <F label="Price (£)"><input name="season_price" type="number" inputMode="decimal" min={0} step="any" value={r.price} onChange={(e) => set("price", e.target.value)} /></F>
          </>)} />
        </fieldset>
        <fieldset className="det-group"><legend>Times you’re closed (optional)</legend>
          <Rows initial={open?.blocked ?? []} add="Add a closed time" blank={{ from: "", to: "" }} render={(r, set) => (<>
            <F label="First day closed"><input name="block_from" type="date" value={r.from} onChange={(e) => set("from", e.target.value)} /></F>
            <F label="Last day closed"><input name="block_to" type="date" value={r.to} onChange={(e) => set("to", e.target.value)} /></F>
          </>)} />
        </fieldset>
      </div>
    </div>
  );
}

/** Extras and transfers guests add at checkout, extra nights, notice and date changes. */
export function RulesEditor({ o }: { o: BookingOptions }) {
  return (
    <div className="stack">
      <fieldset className="det-group"><legend>Extras guests can add when they book</legend>
        <p className="small muted" style={{ margin: 0 }}>Airport transfers, massages, trips. Guests pay with their booking, and the same commission and refund rules apply. For things guests pay you for on the day, use “What’s included”.</p>
        <Rows initial={(o.extras ?? []).map((x) => ({ name: x.name, id: x.id, kind: x.kind as string, about: x.about ?? "", price: String(x.price_pence / 100), per: x.per as string, max: String(x.max) }))} add="Add an extra"
          blank={{ name: "", id: "", kind: "extra", about: "", price: "", per: "person", max: "1" }}
          ideasLabel="Ideas:" ideas={[{ n: "Airport pickup", k: "transfer" }, { n: "Airport drop-off", k: "transfer" }, { n: "One-hour massage", k: "extra" }, { n: "Private yoga class", k: "extra" }, { n: "Yoga mat hire", k: "extra" }].map((x) => ({ label: x.n, row: { name: x.n, id: "", kind: x.k, about: "", price: "", per: "person", max: "1" } }))}
          render={(r, set) => (
            <div className="room-edit"><input type="hidden" name="sx_id" value={r.id} />
              <div className="form-grid tight">
                <F label="Name"><input name="sx_name" maxLength={100} value={r.name} onChange={(e) => set("name", e.target.value)} /></F>
                <F label="Type"><select name="sx_kind" value={r.kind} onChange={(e) => set("kind", e.target.value)}><option value="extra">Extra</option><option value="transfer">Transfer</option></select></F>
                <F label="Price (£)"><input name="sx_price" type="number" inputMode="decimal" min={0} step="any" value={r.price} onChange={(e) => set("price", e.target.value)} /></F>
                <F label="Charged"><select name="sx_per" value={r.per} onChange={(e) => set("per", e.target.value)}><option value="person">Per person</option><option value="booking">Per booking</option></select></F>
                <F label={r.per === "booking" ? "Most per booking" : "Most per person"}><input name="sx_max" type="number" inputMode="numeric" min={1} max={10} value={r.max} onChange={(e) => set("max", e.target.value)} /></F>
              </div>
              <F label="Details (optional)"><input name="sx_about" maxLength={300} value={r.about} onChange={(e) => set("about", e.target.value)} placeholder="From Faro Airport, up to 3 people" /></F>
            </div>
          )} />
      </fieldset>
      <fieldset className="det-group"><legend>Extra nights</legend>
        <p className="small muted" style={{ margin: 0 }}>Guests can stay on after the retreat ends. Leave both empty if you don’t offer this.</p>
        <div className="form-grid">
          <F label="Price per person, per night (£)"><input name="night_price" type="number" inputMode="decimal" min={0} step="any" defaultValue={o.night ? o.night.price_pence / 100 : ""} /></F>
          <F label="Most extra nights"><input name="night_max" type="number" inputMode="numeric" min={0} max={30} defaultValue={o.night?.max ?? ""} /></F>
        </div>
      </fieldset>
      <fieldset className="det-group"><legend>Booking rules</legend>
        <F label="Notice you need, in days" hint="Guests can’t book later than this many days before the start. Leave empty for 1 day."><input name="notice_days" type="number" inputMode="numeric" min={0} max={180} defaultValue={o.notice_days ?? ""} style={{ maxWidth: 160 }} /></F>
        <label className="check"><input type="checkbox" name="moves" defaultChecked={!!o.moves} /> Let guests move their booking to another date themselves</label>
        <span className="hint">Once only, at the same price, and only while they could still cancel for a full refund. You get an email each time.</span>
      </fieldset>
    </div>
  );
}

export type OptRow = { name: string; id: string; supplement: string; desc: string; kind: string; bed: string; sleeps: string; size: string; features: string; photos: string; quantity: string };

/** Room choices like a hotel listing: type, beds, how many it sleeps, size, features, photos and price. */
export function RoomOptionsEditor({ initial, saved }: { initial: OptRow[]; saved?: OptRow[] }) {
  return <Rows initial={initial} add="Add a room choice" ideasLabel="From your other retreats:" ideas={(saved ?? []).map((row) => ({ label: row.name, row }))}
    blank={{ name: "", id: "", supplement: "0", desc: "", kind: "private", bed: "double", sleeps: "2", size: "", features: "", photos: "", quantity: "" }} render={(r, set) => {
    const feats = r.features ? r.features.split("|") : [];
    const beds = r.kind === "shared" || r.kind === "dorm";
    return (
      <div className="room-edit">
        <input type="hidden" name="opt_id" value={r.id} />
        <input type="hidden" name="opt_features" value={r.features} />
        <input type="hidden" name="opt_photos" value={r.photos} />
        <div className="form-grid">
          <F label="Room name" hint="Choose one or type your own."><SuggestBox name="opt_name" maxLength={80} value={r.name} onChange={(v) => set("name", v)} placeholder="Garden double room"
            options={matching(ROOM_IDEAS.map((x) => x.name), r.name).filter((x) => x !== r.name).map((x) => ({ key: x, text: x }))}
            onPick={(name) => { const x = ROOM_IDEAS.find((y) => y.name === name)!; set("name", name); set("kind", x.kind); set("bed", x.bed); set("sleeps", String(x.sleeps)); if (x.feature && !feats.includes(x.feature)) set("features", [...feats, x.feature].join("|")); }} /></F>
          <F label="Type"><select name="opt_kind" value={r.kind} onChange={(e) => set("kind", e.target.value)}>{Object.entries(ROOM_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>
          <F label="Beds"><select name="opt_bed" value={r.bed} onChange={(e) => set("bed", e.target.value)}><option value="">Not set</option>{Object.entries(BEDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>
          <F label="Sleeps" hint="People sharing one room"><input name="opt_sleeps" type="number" inputMode="numeric" min={1} max={20} value={r.sleeps} onChange={(e) => set("sleeps", e.target.value)} /></F>
          <F label={beds ? "How many beds in total" : "How many of these rooms"} hint="We stop selling this type when they’re gone. Leave empty for no limit."><input name="opt_quantity" type="number" inputMode="numeric" min={1} max={200} value={r.quantity} onChange={(e) => set("quantity", e.target.value)} /></F>
          <F label="Extra per person (£)" hint="Added to the date’s price"><input name="opt_supplement" type="number" inputMode="decimal" min={0} step="any" value={r.supplement} onChange={(e) => set("supplement", e.target.value)} /></F>
          <F label="Size in m² (optional)"><input name="opt_size" type="number" inputMode="numeric" min={0} value={r.size} onChange={(e) => set("size", e.target.value)} /></F>
        </div>
        <F label="Describe the room"><textarea name="opt_desc" value={r.desc} onChange={(e) => set("desc", e.target.value)} placeholder="A quiet double room facing the garden, with its own bathroom and a terrace." /></F>
        <div className="fld"><span className="lbl">Features</span><div className="check-grid">{ROOM_FEATURES.map((x) => (
          <label key={x}><input type="checkbox" checked={feats.includes(x)} onChange={(e) => set("features", (e.target.checked ? [...feats, x] : feats.filter((y) => y !== x)).join("|"))} /> {x}</label>
        ))}</div></div>
        <PhotoField label="Room photos" max={8} folder="rooms" value={r.photos ? r.photos.split("|") : []} onChange={(v) => set("photos", v.join("|"))} />
      </div>
    );
  }} />;
}

type RoomRow = { id: string; name: string; type: string; beds: string };
export function VenueRoomsEditor({ initial }: { initial: RoomRow[] }) {
  return <Rows initial={initial} add="Add a room" blank={{ id: "", name: "", type: "shared", beds: "2" }} render={(r, set) => (
    <>
      <input type="hidden" name="room_id" value={r.id} />
      <F label="Room name or number"><input name="room_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Room 1" /></F>
      <F label="Type"><select name="room_type" value={r.type} onChange={(e) => set("type", e.target.value)}><option value="shared">Shared</option><option value="private">Private</option></select></F>
      <F label="Beds"><input name="room_beds" type="number" min={1} max={20} value={r.beds} onChange={(e) => set("beds", e.target.value)} /></F>
    </>
  )} />;
}

/** Search our airport list by name, town or code. */
export function AirportFinder({ country, onPick }: { country: string; onPick: (a: { code: string; name: string }) => void }) {
  const [q, setQ] = useState("");
  const found = findAirports(q, country);
  return (
    <div className="finder">
      <F label="Find an airport" hint={`Search ${AIRPORTS.length} airports by name, town or code. If yours isn’t there, type it in below.`}>
        <input type="search" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found[0]) { onPick(found[0]); setQ(""); } } }} placeholder="Faro, Bali, LGW…" />
      </F>
      <div role="status">{q.trim().length > 0 && (found.length ? <ul>{found.map((a) => <li key={a.code}><button type="button" onClick={() => { onPick(a); setQ(""); }}><b>{a.code}</b> {a.name}, {a.country}</button></li>)}</ul> : <p className="hint">No match. Type it in below.</p>)}</div>
    </div>
  );
}

/** Uploads straight from the browser to Supabase Storage (public bucket retreat-photos/<user id>/<retreat>/<rooms, food, team…>/…). */
async function uploadPhotos(files: File[], userId: string, folder: string, minPx: number): Promise<{ urls: string[]; error: string }> {
  const store = createClient().storage.from("retreat-photos");
  const urls: string[] = [];
  let error = "";
  for (const f of files) {
    if (!f.type.startsWith("image/") || f.size > 8 * 1024 * 1024) { error = `${f.name} can’t be used. Photos must be images under 8 MB.`; continue; }
    const src = URL.createObjectURL(f);
    const size = await new Promise<number>((res) => { const img = new Image(); img.onload = () => res(Math.max(img.width, img.height)); img.onerror = () => res(0); img.src = src; });
    URL.revokeObjectURL(src);
    if (!size) { error = `We couldn’t open ${f.name}. Save it as a JPG and try again.`; continue; }
    if (size < minPx) { error = `${f.name} is too small. It needs to be at least ${minPx} pixels on its longest side.`; continue; }
    const path = `${userId}/${folder ? `${folder}/` : ""}${crypto.randomUUID()}.${(f.name.split(".").pop() || "jpg").toLowerCase()}`;
    const { error: failed } = await store.upload(path, f, { contentType: f.type });
    if (failed) { error = `${f.name} didn’t upload. Please try again.`; continue; }
    urls.push(store.getPublicUrl(path).data.publicUrl);
  }
  return { urls, error };
}

/** Photos kept by the parent: upload, choose from photos already here, reorder and remove. */
export function PhotoField({ value, onChange, label, hint, max, folder = "", minPx = 1200, id }: { value: string[]; onChange: (v: string[]) => void; label: string; hint?: string; max: number; folder?: string; minPx?: number; id?: string }) {
  const { userId, gallery, retreat } = useContext(PhotoContext);
  const into = [retreat, folder].filter(Boolean).join("/");
  const auto = useId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [pick, setPick] = useState(false);
  const others = gallery.filter((u) => !value.includes(u));
  async function upload(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []).slice(0, Math.max(0, max - value.length));
    if (!files.length) return;
    setBusy(true); setErr("");
    try { const r = await uploadPhotos(files, userId, into, minPx); onChange([...value, ...r.urls].slice(0, max)); setErr(r.error); }
    catch { setErr("The upload stopped. Check your connection and try again."); }
    input.value = "";
    setBusy(false);
  }
  const move = (i: number, to: number) => { const v = [...value]; v.splice(to, 0, ...v.splice(i, 1)); onChange(v); };
  return (
    <div className="stack photo-field">
      {value.length > 0 && <div className={`photo-grid${max > 1 ? (folder === "food" ? " plain" : "") : " one"}`}>{value.map((u, i) => (
        <figure key={u}><img src={u} alt={`Photo ${i + 1}`} loading="lazy" />
          {i > 0 && <button type="button" className="mv" aria-label={`Move photo ${i + 1} earlier`} onClick={() => move(i, i - 1)}>‹</button>}
          <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(value.filter((x) => x !== u))}>×</button></figure>
      ))}</div>}
      {value.length < max && <div className="fld"><label htmlFor={id ?? auto}>{label}</label><input id={id ?? auto} type="file" accept="image/*" multiple={max > 1} disabled={busy} onChange={(e) => upload(e.target)} />
        <span className="hint" role="status">{busy ? "Uploading…" : hint ?? (max > 1 ? `Up to ${max} photos.` : "")}</span></div>}
      {value.length < max && others.length > 0 && <button type="button" className="link-btn small" aria-expanded={pick} onClick={() => setPick(!pick)}>{pick ? "Hide your photos" : "Choose from photos you’ve already added"}</button>}
      {pick && value.length < max && <div className="photo-pick">{others.slice(0, 60).map((u, i) => <button key={u} type="button" aria-label={`Use saved photo ${i + 1}`} onClick={() => { onChange([...value, u].slice(0, max)); if (max === 1) setPick(false); }}><img src={u} alt="" loading="lazy" /></button>)}</div>}
      {err && <p className="notice error" role="alert">{err}</p>}
    </div>
  );
}

/** The same, saved with the form it sits in. */
export function PhotosEditor({ initial, name = "images", label = "Add photos", hint, folder = "photos" }: { initial: string[]; name?: string; label?: string; hint?: string; folder?: string }) {
  const [urls, setUrls] = useState<string[]>(initial);
  return (<>
    {urls.map((u) => <input key={u} type="hidden" name={name} value={u} />)}
    <PhotoField id={`photos-${name}`} label={label} max={MAX_PHOTOS} folder={folder} value={urls} onChange={setUrls}
      hint={hint ?? "Real photos of your venue only: no stock photos, logos, watermarks, text, QR codes or contact details. At least 1200 pixels on the longest side, up to 8 MB each. The first photo is the cover."} />
  </>);
}

/** Food photos, with tick boxes for the meal each one shows. */
export function FoodPhotos({ initial, meals: saved }: { initial: string[]; meals?: Record<string, string[]> }) {
  const [urls, setUrls] = useState(initial);
  const [meals, setMeals] = useState<Record<string, string[]>>(saved ?? {});
  const tick = (u: string, m: string, on: boolean) => setMeals((all) => ({ ...all, [u]: on ? [...(all[u] ?? []), m] : (all[u] ?? []).filter((x) => x !== m) }));
  const kept = Object.fromEntries(urls.filter((u) => meals[u]?.length).map((u) => [u, meals[u]]));
  return (<>
    {urls.map((u) => <input key={u} type="hidden" name="food_photos" value={u} />)}
    <input type="hidden" name="food_photo_meals" value={JSON.stringify(kept)} />
    <PhotoField id="photos-food_photos" label="Food photos" max={12} folder="food" value={urls} onChange={setUrls} hint="Real photos of the meals you serve. At least 1200 pixels on the longest side." />
    {urls.length > 0 && <fieldset className="det-group"><legend>Which meal does each photo show?</legend>
      <ul className="meal-list">{urls.map((u, i) => <li key={u}><img src={u} alt={`Food photo ${i + 1}`} loading="lazy" />
        <div className="fld" role="group" aria-label={`Meals in food photo ${i + 1}`}><div className="check-grid">{MEALS.map((m) => <label key={m}><input type="checkbox" checked={!!meals[u]?.includes(m)} onChange={(e) => tick(u, m, e.target.checked)} /> {m}</label>)}</div></div></li>)}</ul>
    </fieldset>}
  </>);
}

/** Uploads a certificate or insurance document to the private bucket, then fills the hidden `path` field. On a phone or tablet the camera can be used instead. */
export function DocumentUpload({ userId, type }: { userId: string; type: string }) {
  const id = useId();
  const [path, setPath] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    if (!/^(application\/pdf|image\/)/.test(file.type)) { setMsg({ text: "Use a PDF or a photo.", bad: true }); return; }
    if (file.size > 10 * 1024 * 1024) { setMsg({ text: "Files must be under 10 MB.", bad: true }); return; }
    setBusy(true); setMsg({ text: "Uploading…" });
    try {
      const p = `${userId}/${type}-${Date.now()}.${(file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "")}`;
      const { error } = await createClient().storage.from("host-documents").upload(p, file, { contentType: file.type });
      if (error) setMsg({ text: "It didn’t upload. Use a PDF or a JPG photo and try again.", bad: true });
      else { setPath(p); setMsg({ text: `Ready to send: ${file.name}` }); }
    } catch { setMsg({ text: "The upload stopped. Check your connection and try again.", bad: true }); }
    setBusy(false); input.value = "";
  }
  return (
    <div className="stack">
      <input type="hidden" name="path" value={path} />
      <div className="form-grid">
        <div className="fld"><label htmlFor={`${id}f`}>Choose a file</label><input id={`${id}f`} type="file" accept="application/pdf,image/*" disabled={busy} onChange={(e) => upload(e.target)} /><span className="hint">PDF or photo, up to 10 MB. Only our team can open it.</span></div>
        <div className="fld touch-only"><label htmlFor={`${id}c`}>Or take a photo</label><input id={`${id}c`} type="file" accept="image/*" capture="environment" disabled={busy} onChange={(e) => upload(e.target)} /><span className="hint">Lay it flat, with all four corners showing.</span></div>
      </div>
      {msg && <p className={`notice${msg.bad ? " error" : ""}`} role={msg.bad ? "alert" : "status"} style={{ margin: 0 }}>{msg.text}</p>}
    </div>
  );
}
