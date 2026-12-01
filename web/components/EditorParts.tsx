"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/** Generic repeating rows. `render` draws one row's fields (names must be arrays like date_start). */
export function Rows<T extends object>({ initial, blank, render, add }: { initial: T[]; blank: T; render: (row: T, set: (k: keyof T, v: string) => void) => React.ReactNode; add: string }) {
  const [rows, setRows] = useState<T[]>(initial.length ? initial : [blank]);
  return (
    <div className="editor-rows">
      {rows.map((r, i) => (
        <div key={i} className="editor-row">
          {render(r, (k, val) => setRows(rows.map((x, j) => (j === i ? { ...x, [k]: val } : x))))}
          <button type="button" className="btn btn-outline" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove">✕</button>
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-sm" style={{ justifySelf: "start" }} onClick={() => setRows([...rows, { ...blank }])}>+ {add}</button>
    </div>
  );
}

type DateRow = { id: string; start: string; end: string; capacity: string; price: string; deposit: string; status: string; booked: string };

export function DatesEditor({ initial, days }: { initial: DateRow[]; days: number }) {
  return <Rows initial={initial} add="Add a date" blank={{ id: "", start: "", end: "", capacity: "12", price: "", deposit: "", status: "open", booked: "0" }} render={(r, set) => (
    <>
      <input type="hidden" name="date_id" value={r.id} />
      <div className="fld"><label>Starts</label><input name="date_start" type="date" value={r.start} required onChange={(e) => {
        set("start", e.target.value);
        if (e.target.value && !r.end) { const d = new Date(e.target.value + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + Math.max(0, days - 1)); set("end", d.toISOString().slice(0, 10)); }
      }} /></div>
      <div className="fld"><label>Ends</label><input name="date_end" type="date" value={r.end} onChange={(e) => set("end", e.target.value)} /></div>
      <div className="fld"><label>Places</label><input name="date_capacity" type="number" min={0} value={r.capacity} onChange={(e) => set("capacity", e.target.value)} />{r.booked !== "0" && <span className="hint">{r.booked} booked</span>}</div>
      <div className="fld"><label>Price pp £</label><input name="date_price" type="number" min={1} step="1" value={r.price} required onChange={(e) => set("price", e.target.value)} /></div>
      <div className="fld"><label>Deposit pp £</label><input name="date_deposit" type="number" min={1} step="1" value={r.deposit} required onChange={(e) => set("deposit", e.target.value)} /></div>
      <div className="fld"><label>Status</label><select name="date_status" value={r.status} onChange={(e) => set("status", e.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option></select></div>
    </>
  )} />;
}

type OptRow = { id: string; name: string; supplement: string; desc: string; kind: string; bed: string; sleeps: string; size: string; features: string; photos: string };

const ROOM_KINDS: Record<string, string> = { shared: "Shared room", private: "Private room", dorm: "Dormitory", villa: "Private villa or house", tent: "Tent or glamping" };
const BEDS: Record<string, string> = { double: "1 double bed", queen: "1 queen bed", king: "1 king bed", twin: "2 single beds (twin)", single: "1 single bed", triple: "3 single beds", bunks: "Bunk beds", mixed: "Mix of beds" };
const ROOM_FEATURES = ["Ensuite bathroom", "Shared bathroom", "Air conditioning", "Fan", "Balcony or terrace", "Sea view", "Garden view", "Mountain view", "Wi-fi", "Desk", "Wardrobe", "Mosquito net", "Kettle", "Bathtub", "Private pool", "Kitchen"];

/** Room choices like a hotel listing: type, beds, how many it sleeps, size, features, photos and price. */
export function RoomOptionsEditor({ initial, userId }: { initial: OptRow[]; userId: string }) {
  return <Rows initial={initial} add="Add a room choice" blank={{ id: "", name: "", supplement: "0", desc: "", kind: "private", bed: "double", sleeps: "2", size: "", features: "", photos: "" }} render={(r, set) => {
    const feats = r.features ? r.features.split("|") : [];
    return (
      <div className="room-edit">
        <input type="hidden" name="opt_id" value={r.id} />
        <input type="hidden" name="opt_features" value={r.features} />
        <input type="hidden" name="opt_photos" value={r.photos} />
        <div className="form-grid">
          <div className="fld"><label>Room name</label><input name="opt_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Garden double room" /></div>
          <div className="fld"><label>Type</label><select name="opt_kind" value={r.kind} onChange={(e) => set("kind", e.target.value)}>{Object.entries(ROOM_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label>Beds</label><select name="opt_bed" value={r.bed} onChange={(e) => set("bed", e.target.value)}><option value="">Not set</option>{Object.entries(BEDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="fld"><label>Sleeps</label><input name="opt_sleeps" type="number" min={1} max={20} value={r.sleeps} onChange={(e) => set("sleeps", e.target.value)} /><span className="hint">People sharing this room</span></div>
          <div className="fld"><label>Size m² (optional)</label><input name="opt_size" type="number" min={0} value={r.size} onChange={(e) => set("size", e.target.value)} /></div>
          <div className="fld"><label>Extra per person £</label><input name="opt_supplement" type="number" min={0} value={r.supplement} onChange={(e) => set("supplement", e.target.value)} /><span className="hint">Added to the date’s price</span></div>
        </div>
        <div className="fld"><label>Describe the room</label><textarea name="opt_desc" value={r.desc} onChange={(e) => set("desc", e.target.value)} placeholder="A quiet double room facing the garden, with its own bathroom and a terrace." /></div>
        <div className="fld"><span className="lbl">Features</span><div className="check-grid">{ROOM_FEATURES.map((x) => (
          <label key={x}><input type="checkbox" checked={feats.includes(x)} onChange={(e) => set("features", (e.target.checked ? [...feats, x] : feats.filter((y) => y !== x)).join("|"))} /> {x}</label>
        ))}</div></div>
        <RoomPhotos userId={userId} value={r.photos} onChange={(v) => set("photos", v)} />
      </div>
    );
  }} />;
}

function RoomPhotos({ userId, value, onChange }: { userId: string; value: string; onChange: (v: string) => void }) {
  const urls = value ? value.split("|") : [];
  const [busy, setBusy] = useState(false);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    const supabase = createClient();
    const added: string[] = [];
    for (const f of Array.from(files).slice(0, 8)) {
      if (!f.type.startsWith("image/") || f.size > 8 * 1024 * 1024) continue;
      const path = `${userId}/rooms/${crypto.randomUUID()}.${(f.name.split(".").pop() || "jpg").toLowerCase()}`;
      const { error } = await supabase.storage.from("retreat-photos").upload(path, f, { contentType: f.type });
      if (!error) added.push(supabase.storage.from("retreat-photos").getPublicUrl(path).data.publicUrl);
    }
    onChange([...urls, ...added].slice(0, 8).join("|"));
    setBusy(false);
  }
  return (
    <div className="fld"><span className="lbl">Room photos</span>
      {urls.length > 0 && <div className="photo-grid">{urls.map((u) => <figure key={u}><img src={u} alt="" /><button type="button" aria-label="Remove photo" onClick={() => onChange(urls.filter((x) => x !== u).join("|"))}>×</button></figure>)}</div>}
      <input type="file" accept="image/*" multiple disabled={busy} onChange={(e) => upload(e.target.files)} />
      <span className="hint">{busy ? "Uploading…" : "Up to 8 photos of this room type."}</span>
    </div>
  );
}

type RoomRow = { id: string; name: string; type: string; beds: string };
export function VenueRoomsEditor({ initial }: { initial: RoomRow[] }) {
  return <Rows initial={initial} add="Add a room" blank={{ id: "", name: "", type: "shared", beds: "2" }} render={(r, set) => (
    <>
      <input type="hidden" name="room_id" value={r.id} />
      <div className="fld"><label>Room name or number</label><input name="room_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Room 1" /></div>
      <div className="fld"><label>Type</label><select name="room_type" value={r.type} onChange={(e) => set("type", e.target.value)}><option value="shared">Shared</option><option value="private">Private</option></select></div>
      <div className="fld"><label>Beds</label><input name="room_beds" type="number" min={1} max={20} value={r.beds} onChange={(e) => set("beds", e.target.value)} /></div>
    </>
  )} />;
}

/** Uploads straight from the browser to Supabase Storage (public bucket retreat-photos/<user id>/…). */
export function PhotosEditor({ initial, userId, name = "images", label = "Add photos", hint }: { initial: string[]; userId: string; name?: string; label?: string; hint?: string }) {
  const [urls, setUrls] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setErr("");
    const supabase = createClient();
    const added: string[] = [];
    for (const f of Array.from(files).slice(0, 12)) {
      if (!f.type.startsWith("image/") || f.size > 8 * 1024 * 1024) { setErr("Photos must be images under 8 MB."); continue; }
      const dims = await new Promise<{ w: number; h: number }>((res) => { const img = new Image(); img.onload = () => res({ w: img.width, h: img.height }); img.onerror = () => res({ w: 0, h: 0 }); img.src = URL.createObjectURL(f); });
      if (Math.max(dims.w, dims.h) < 1200) { setErr(`${f.name} is too small. Photos need to be at least 1200 pixels wide.`); continue; }
      const path = `${userId}/${crypto.randomUUID()}.${(f.name.split(".").pop() || "jpg").toLowerCase()}`;
      const { error } = await supabase.storage.from("retreat-photos").upload(path, f, { contentType: f.type });
      if (error) { setErr(error.message); continue; }
      added.push(supabase.storage.from("retreat-photos").getPublicUrl(path).data.publicUrl);
    }
    setUrls((u) => [...u, ...added].slice(0, 24));
    setBusy(false);
  }
  return (
    <div className="stack">
      {urls.map((u) => <input key={u} type="hidden" name={name} value={u} />)}
      {urls.length > 0 && <div className="photo-grid">{urls.map((u, i) => (
        <figure key={u}><img src={u} alt="" onClick={() => setUrls((x) => [x[i], ...x.filter((_, j) => j !== i)])} title="Click to make this the cover photo" style={{ cursor: "pointer" }} />
          <button type="button" aria-label="Remove photo" onClick={() => setUrls(urls.filter((x) => x !== u))}>×</button></figure>
      ))}</div>}
      <div className="fld"><label htmlFor={`photos-${name}`}>{label}</label><input id={`photos-${name}`} type="file" accept="image/*" multiple disabled={busy} onChange={(e) => upload(e.target.files)} />
        <span className="hint">{busy ? "Uploading…" : hint ?? "Real photos of your venue only: no stock photos, logos, watermarks, text, QR codes or contact details. At least 1200px wide. Click a photo to make it the cover."}</span></div>
      {err && <p className="notice error">{err}</p>}
    </div>
  );
}

/** Uploads a certificate or insurance document to the private bucket, then fills the hidden `path` field. */
export function DocumentUpload({ userId, type }: { userId: string; type: string }) {
  const [path, setPath] = useState("");
  const [msg, setMsg] = useState("");
  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setMsg("Files must be under 10 MB."); return; }
    setMsg("Uploading…");
    const p = `${userId}/${type}-${Date.now()}.${(file.name.split(".").pop() || "pdf").toLowerCase()}`;
    const { error } = await createClient().storage.from("host-documents").upload(p, file, { contentType: file.type });
    if (error) { setMsg(error.message); return; }
    setPath(p); setMsg(`Uploaded ${file.name}`);
  }
  return (
    <div className="fld">
      <input type="hidden" name="path" value={path} />
      <input type="file" accept="application/pdf,image/*" onChange={(e) => upload(e.target.files?.[0])} />
      {msg && <span className="hint">{msg}</span>}
    </div>
  );
}
