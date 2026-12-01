"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/** Generic repeating rows. `render` draws one row's fields (names must be arrays like date_start). */
function Rows<T extends object>({ initial, blank, render, add }: { initial: T[]; blank: T; render: (row: T, set: (k: keyof T, v: string) => void) => React.ReactNode; add: string }) {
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

type OptRow = { id: string; name: string; supplement: string; desc: string };
export function RoomOptionsEditor({ initial }: { initial: OptRow[] }) {
  return <Rows initial={initial} add="Add a room choice" blank={{ id: "", name: "", supplement: "0", desc: "" }} render={(r, set) => (
    <>
      <input type="hidden" name="opt_id" value={r.id} />
      <div className="fld"><label>Room choice</label><input name="opt_name" value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Shared twin room" /></div>
      <div className="fld"><label>Extra pp £</label><input name="opt_supplement" type="number" min={0} value={r.supplement} onChange={(e) => set("supplement", e.target.value)} /></div>
      <div className="fld"><label>Note</label><input name="opt_desc" value={r.desc} onChange={(e) => set("desc", e.target.value)} placeholder="Garden view" /></div>
    </>
  )} />;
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
export function PhotosEditor({ initial, userId }: { initial: string[]; userId: string }) {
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
      {urls.map((u) => <input key={u} type="hidden" name="images" value={u} />)}
      {urls.length > 0 && <div className="photo-grid">{urls.map((u, i) => (
        <figure key={u}><img src={u} alt="" onClick={() => setUrls((x) => [x[i], ...x.filter((_, j) => j !== i)])} title="Click to make this the cover photo" style={{ cursor: "pointer" }} />
          <button type="button" aria-label="Remove photo" onClick={() => setUrls(urls.filter((x) => x !== u))}>×</button></figure>
      ))}</div>}
      <div className="fld"><label htmlFor="photos">Add photos</label><input id="photos" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => upload(e.target.files)} />
        <span className="hint">{busy ? "Uploading…" : "Real photos of your venue only: no stock photos, logos, watermarks, text, QR codes or contact details. At least 1200px wide. Click a photo to make it the cover."}</span></div>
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
