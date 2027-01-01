"use client";
import { useRef, useState } from "react";
import { photo, THUMB } from "@/lib/photo.ts";
import { PICTURE_RULE } from "@/lib/picture.ts";
import { PictureError, uploadPicture } from "@/lib/upload-picture.ts";

/** Choose a photo from the phone's gallery or the computer, shrink it, and upload it to your own folder. */
export function PhotoPicker({ name, userId, initial, label = "Profile photo" }: { name: string; userId: string; initial?: string | null; label?: string }) {
  const [url, setUrl] = useState(initial ?? "");
  const [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function pick(file?: File) {
    if (!file) return;
    setErr(""); setMsg("Making your photo smaller and uploading it…");
    try {
      setUrl(await uploadPicture("profile-photos", userId, file, { max: 1200 }));
      setMsg("Photo ready. Press Save to keep it.");
    } catch (e) { setMsg(""); setErr(e instanceof PictureError ? e.message : "Upload failed. Please try again."); }
  }

  return (
    <div className="photo-picker">
      <input type="hidden" name={name} value={url} />
      <span className="pp-preview">{url ? <img {...photo(url, THUMB, "1:1")} alt="" /> : <span aria-hidden="true">+</span>}</span>
      <div>
        <span className="lbl">{label}</span>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => input.current?.click()}>{url ? "Change photo" : "Choose a photo"}</button>
          {url && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setUrl(""); setErr(""); setMsg("Photo removed. Press Save."); }}>Remove</button>}
        </div>
        <span className="hint" role="status">{msg || `From your phone or computer. ${PICTURE_RULE}`}</span>
        {err && <div className="notice error" role="alert">{err}</div>}
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}
