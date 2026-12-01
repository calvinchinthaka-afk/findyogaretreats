"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type RoomRow = { id?: string; name: string; price: string; description: string };
type DateRow = { id?: string; start: string; end: string; spaces: string };

export function RoomsEditor({ initial }: { initial: RoomRow[] }) {
  const [rows, setRows] = useState<RoomRow[]>(initial.length ? initial : [{ name: "", price: "", description: "" }]);
  const set = (i: number, k: keyof RoomRow, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="editor-rows">
      {rows.map((r, i) => (
        <div key={i} className="editor-row">
          <input type="hidden" name="room_id" value={r.id ?? ""} />
          <div className="fld"><label>Room or package</label><input name="room_name" value={r.name} onChange={(e) => set(i, "name", e.target.value)} placeholder="Shared twin room" /></div>
          <div className="fld"><label>Price per person</label><input name="room_price" type="number" min={1} step="0.01" value={r.price} onChange={(e) => set(i, "price", e.target.value)} placeholder="890" /></div>
          <div className="fld"><label>Short note</label><input name="room_desc" value={r.description} onChange={(e) => set(i, "description", e.target.value)} placeholder="Garden view" /></div>
          <button type="button" className="btn btn-outline" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove room">✕</button>
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-sm" style={{ justifySelf: "start" }} onClick={() => setRows([...rows, { name: "", price: "", description: "" }])}>+ Add a room</button>
    </div>
  );
}

export function DatesEditor({ initial, days }: { initial: DateRow[]; days: number }) {
  const [rows, setRows] = useState<DateRow[]>(initial.length ? initial : [{ start: "", end: "", spaces: "10" }]);
  const set = (i: number, k: keyof DateRow, v: string) => setRows(rows.map((r, j) => {
    if (j !== i) return r;
    const next = { ...r, [k]: v };
    if (k === "start" && v && !r.end) { const d = new Date(v + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + Math.max(0, days - 1)); next.end = d.toISOString().slice(0, 10); }
    return next;
  }));
  return (
    <div className="editor-rows">
      {rows.map((r, i) => (
        <div key={i} className="editor-row dates">
          <input type="hidden" name="date_id" value={r.id ?? ""} />
          <div className="fld"><label>Starts</label><input name="date_start" type="date" value={r.start} onChange={(e) => set(i, "start", e.target.value)} /></div>
          <div className="fld"><label>Ends</label><input name="date_end" type="date" value={r.end} onChange={(e) => set(i, "end", e.target.value)} /></div>
          <div className="fld"><label>Places</label><input name="date_spaces" type="number" min={0} value={r.spaces} onChange={(e) => set(i, "spaces", e.target.value)} /></div>
          <button type="button" className="btn btn-outline" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove date">✕</button>
        </div>
      ))}
      <button type="button" className="btn btn-outline btn-sm" style={{ justifySelf: "start" }} onClick={() => setRows([...rows, { start: "", end: "", spaces: "10" }])}>+ Add a date</button>
    </div>
  );
}

/** Uploads straight from the browser to Supabase Storage (bucket retreat-photos/<user id>/…). */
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
      const path = `${userId}/${crypto.randomUUID()}.${(f.name.split(".").pop() || "jpg").toLowerCase()}`;
      const { error } = await supabase.storage.from("retreat-photos").upload(path, f, { contentType: f.type, upsert: false });
      if (error) { setErr(error.message); continue; }
      added.push(supabase.storage.from("retreat-photos").getPublicUrl(path).data.publicUrl);
    }
    setUrls((u) => [...u, ...added].slice(0, 24));
    setBusy(false);
  }
  const move = (i: number) => setUrls((u) => [u[i], ...u.filter((_, j) => j !== i)]);
  return (
    <div className="stack">
      {urls.map((u) => <input key={u} type="hidden" name="images" value={u} />)}
      {urls.length > 0 && (
        <div className="photo-grid">
          {urls.map((u, i) => (
            <figure key={u}>
              <img src={u} alt="" onClick={() => move(i)} title="Click to make this the cover photo" style={{ cursor: "pointer" }} />
              <button type="button" aria-label="Remove photo" onClick={() => setUrls(urls.filter((x) => x !== u))}>×</button>
            </figure>
          ))}
        </div>
      )}
      <div className="fld"><label htmlFor="photos">Add photos</label><input id="photos" type="file" accept="image/*" multiple disabled={busy} onChange={(e) => upload(e.target.files)} />
        <span className="hint">{busy ? "Uploading…" : "Up to 24 photos. Click a photo to make it the cover. Landscape photos look best."}</span></div>
      {err && <p className="notice error">{err}</p>}
    </div>
  );
}
