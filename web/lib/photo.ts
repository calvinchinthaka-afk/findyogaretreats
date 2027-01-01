// Photo sizes. Unsplash can send any width, so phones get small files and large screens sharp ones.
// Uploaded photos (Supabase storage) come with smaller copies beside them: see lib/picture.ts.
import { smallerWidths } from "./picture.ts";
const WIDTHS = [320, 480, 640, 800, 1200, 1600, 2000];

/** Props for an <img>: `sizes` says how wide the photo is shown, e.g. "(max-width: 700px) 92vw, 360px".
 *  `shape` is the shape of its frame, e.g. "3:4": Unsplash crops to it, so nothing unseen is downloaded and tall frames stay sharp. */
export function photo(url: string | null | undefined, sizes: string, shape?: string): { src?: string; srcSet?: string; sizes?: string } {
  if (!url) return {};
  const own = /^(.+\/storage\/v1\/object\/public\/.+_(\d+)x(\d+))\.jpg$/.exec(url), width = own ? +own[2] : 0, small = smallerWidths(width);
  if (own && small.length) {
    // A wide photo in a tall frame loses its sides, so each copy covers less of the frame than its width says.
    const [fw, fh] = (shape ?? "0:1").split(":").map(Number), crop = fw ? Math.max(1, width / +own[3] / (fw / fh)) : 1, says = (w: number) => `${Math.round(w / crop)}w`;
    return { sizes, srcSet: [...small.map((w) => `${own[1]}-${w}.jpg ${says(w)}`), `${url} ${says(width)}`].join(", "), src: url };
  }
  if (!/^https:\/\/images\.unsplash\.com\/[^?]+\?.*\bw=\d+/.test(url)) return { src: url };
  // cs=tinysrgb leaves out the 3 KB colour profile, which can be half of a small photo.
  const base = url.replace(/&(h|ar|cs)=[^&]*/g, "") + (shape ? `&ar=${shape}` : "") + "&cs=tinysrgb";
  const at = (w: number) => base.replace(/([?&])w=\d+/, `$1w=${w}`);
  return { sizes, srcSet: WIDTHS.filter((w) => !shape || w <= 1200).map((w) => `${at(w)} ${w}w`).join(", "), src: at(800) };
}
export const CARD = "(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 380px";
export const THUMB = "120px";
export const GRID = "(max-width: 480px) 46vw, 220px";
export const TILE = "(max-width: 760px) 42vw, (max-width: 1240px) 23vw, 290px";
