"use client";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

/** Choose a photo from the phone's gallery or the computer, shrink it, and upload it to your own folder. */
export function PhotoPicker({ name, userId, initial, label = "Profile photo" }: { name: string; userId: string; initial?: string | null; label?: string }) {
  const [url, setUrl] = useState(initial ?? "");
  const [msg, setMsg] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function shrink(file: File): Promise<Blob> {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("Couldn’t read that photo"))), "image/jpeg", 0.85));
  }

  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setMsg("Please choose a photo."); return; }
    setMsg("Uploading…");
    try {
      const blob = await shrink(file);
      const supabase = createClient();
      const path = `${userId}/${Date.now()}.jpg`;
      const { error } = await supabase.storage.from("profile-photos").upload(path, blob, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      setUrl(supabase.storage.from("profile-photos").getPublicUrl(path).data.publicUrl);
      setMsg("Photo ready. Press Save to keep it.");
    } catch (e) { setMsg((e as Error).message || "Upload failed. Please try again."); }
  }

  return (
    <div className="photo-picker">
      <input type="hidden" name={name} value={url} />
      <span className="pp-preview">{url ? <img src={url} alt="" /> : <span aria-hidden="true">+</span>}</span>
      <div>
        <span className="lbl">{label}</span>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => input.current?.click()}>{url ? "Change photo" : "Choose a photo"}</button>
          {url && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setUrl(""); setMsg("Photo removed. Press Save."); }}>Remove</button>}
        </div>
        <span className="hint">{msg || "From your phone’s gallery or camera, or your computer."}</span>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}
