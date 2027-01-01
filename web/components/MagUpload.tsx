"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { PictureError, uploadPicture } from "@/lib/upload-picture.ts";

/** Moderators upload the issue PDF, or an image that is made smaller first, to the public "magazine" bucket. */
export function MagUpload({ name, accept, folder }: { name: string; accept: string; folder: string }) {
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  async function upload(file?: File) {
    if (!file) return;
    if (file.type.startsWith("image/")) {
      setMsg("Uploading…");
      try { setUrl(await uploadPicture("magazine", folder, file)); setMsg(`Uploaded ${file.name}. Press Save.`); }
      catch (e) { setMsg(e instanceof PictureError ? e.message : "Upload failed. Please try again."); }
      return;
    }
    if (file.size > 50 * 1024 * 1024) { setMsg("Files must be under 50 MB."); return; }
    setMsg("Uploading…");
    const supabase = createClient();
    const path = `${folder}/${Date.now()}-${file.name.replace(/[^a-z0-9.\-]+/gi, "-").toLowerCase()}`;
    const { error } = await supabase.storage.from("magazine").upload(path, file, { contentType: file.type });
    if (error) { setMsg(error.message); return; }
    setUrl(supabase.storage.from("magazine").getPublicUrl(path).data.publicUrl);
    setMsg(`Uploaded ${file.name}. Press Save.`);
  }
  return (
    <div className="fld">
      <input type="hidden" name={name} value={url} />
      <input type="file" accept={accept} onChange={(e) => upload(e.target.files?.[0])} />
      {msg && <span className="hint">{msg}</span>}
    </div>
  );
}
