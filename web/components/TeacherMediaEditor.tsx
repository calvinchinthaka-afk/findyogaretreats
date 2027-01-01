"use client";
import { GRID, photo } from "@/lib/photo.ts";
import { PICTURE_CARE } from "@/lib/picture.ts";
import { useState } from "react";
import { PhotoContext, PhotoField } from "./EditorParts";
import { MAX_SAVED_PHOTOS, MAX_SHOWN_PHOTOS, MAX_VIDEOS, type TeacherMedia } from "@/lib/teacher-media";

/** Pictures and videos for the teacher page. The tick box decides what visitors see. */
export function TeacherMediaEditor({ userId, gallery, initial }: { userId: string; gallery: string[]; initial?: TeacherMedia | null }) {
  const [photos, setPhotos] = useState(initial?.photos ?? []);
  const shown = photos.filter((p) => p.show).length;
  const full = shown >= MAX_SHOWN_PHOTOS;
  // New pictures are ticked until six are showing.
  const add = (urls: string[]) => setPhotos((now) => {
    let left = MAX_SHOWN_PHOTOS - now.filter((p) => p.show).length;
    return [...now, ...urls.filter((u) => !now.some((p) => p.url === u)).map((url) => ({ url, show: left-- > 0 }))].slice(0, MAX_SAVED_PHOTOS);
  });
  const first = (i: number) => setPhotos((now) => [now[i], ...now.filter((_, n) => n !== i)]);
  return (
    <PhotoContext.Provider value={{ userId, gallery: gallery.filter((u) => !photos.some((p) => p.url === u)) }}>
      <fieldset className="wiz-plain stack">
        <legend className="media-legend">Pictures</legend>
        <p className="hint" style={{ margin: 0 }}>Keep up to {MAX_SAVED_PHOTOS} and tick up to {MAX_SHOWN_PHOTOS} to show on your teacher page. <span role="status">{shown} of {MAX_SHOWN_PHOTOS} ticked.</span></p>
        {photos.length > 0 && <ul className="media-list">{photos.map((p, i) => (
          <li key={p.url}>
            <input type="hidden" name="media_photo" value={p.url} />
            <img {...photo(p.url, GRID, "1:1")} alt={`Picture ${i + 1}`} loading="lazy" />
            <label className="check"><input type="checkbox" name="media_photo_show" value={p.url} checked={p.show} disabled={!p.show && full}
              onChange={(e) => setPhotos(photos.map((x) => (x.url === p.url ? { ...x, show: e.target.checked } : x)))} /> Show on my teacher page</label>
            <div className="row">
              {i > 0 && <button type="button" className="link-btn small" onClick={() => first(i)} aria-label={`Put picture ${i + 1} first`}>Put first</button>}
              <button type="button" className="link-btn small" onClick={() => setPhotos(photos.filter((x) => x.url !== p.url))} aria-label={`Remove picture ${i + 1}`}>Remove</button>
            </div>
          </li>
        ))}</ul>}
        {photos.length < MAX_SAVED_PHOTOS && <PhotoField id="media-photos" label="Add pictures" value={[]} onChange={add} max={MAX_SAVED_PHOTOS - photos.length} folder="teacher" minPx={800}
          hint={`Your own pictures, at least 800 pixels on the longest side. ${PICTURE_CARE}`} />}
      </fieldset>
      <fieldset className="wiz-plain stack">
        <legend className="media-legend">Videos</legend>
        <p className="hint" style={{ margin: 0 }}>Up to {MAX_VIDEOS} links from YouTube or Vimeo.</p>
        {Array.from({ length: MAX_VIDEOS }, (_, i) => (
          <div key={i} className="fld">
            <label htmlFor={`media_video_${i}`}>Video {i + 1} (optional)</label>
            <input id={`media_video_${i}`} name={`media_video_${i}`} type="url" maxLength={300} defaultValue={initial?.videos?.[i]?.url ?? ""} placeholder="https://youtu.be/…" />
            <label className="check"><input type="checkbox" name={`media_video_show_${i}`} defaultChecked={initial?.videos?.[i]?.show ?? true} /> Show on my teacher page</label>
          </div>
        ))}
      </fieldset>
    </PhotoContext.Provider>
  );
}
