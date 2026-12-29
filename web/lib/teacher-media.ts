// Pictures and videos on a teacher page. The teacher keeps a small set and ticks the ones to show.
import { isPhotoUrl, videoEmbed } from "./retreat-details.ts";

export type MediaItem = { url: string; show: boolean };
export type TeacherMedia = { photos?: MediaItem[]; videos?: MediaItem[] };
export const MAX_SAVED_PHOTOS = 12, MAX_SHOWN_PHOTOS = 6, MAX_VIDEOS = 2;

/** Each picture sends its address in `media_photo`; ticked ones also send it in `media_photo_show`. Videos work by position. */
export function mediaFromForm(f: FormData): { media: TeacherMedia; error?: string } {
  const all = (k: string) => f.getAll(k).map((x) => String(x).trim());
  const ticked = new Set(all("media_photo_show"));
  let left = MAX_SHOWN_PHOTOS;
  const photos = [...new Set(all("media_photo"))].filter(isPhotoUrl).slice(0, MAX_SAVED_PHOTOS).map((url) => ({ url, show: ticked.has(url) && left-- > 0 }));
  const videos: MediaItem[] = [];
  for (let i = 0; i < MAX_VIDEOS; i++) {
    const url = String(f.get(`media_video_${i}`) ?? "").trim().slice(0, 300);
    if (!url) continue;
    if (!videoEmbed(url)) return { media: {}, error: "Video links must be from YouTube or Vimeo, for example https://youtu.be/…" };
    videos.push({ url, show: f.get(`media_video_show_${i}`) === "on" });
  }
  return { media: { photos, videos } };
}

/** What visitors see. */
export const shownMedia = (m: TeacherMedia | null | undefined) => ({
  photos: (m?.photos ?? []).filter((x) => x.show && isPhotoUrl(x.url)).slice(0, MAX_SHOWN_PHOTOS).map((x) => x.url),
  videos: (m?.videos ?? []).filter((x) => x.show).map((x) => videoEmbed(x.url)).filter((x): x is string => !!x).slice(0, MAX_VIDEOS),
});
