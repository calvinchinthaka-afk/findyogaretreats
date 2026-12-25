// Photo sizes. Unsplash can send any width, so phones get small files and large screens sharp ones.
// Uploaded photos (Supabase storage) come in one size and are used as they are.
const WIDTHS = [320, 480, 640, 800, 1200, 1600, 2000];

/** Props for an <img>: `sizes` says how wide the photo is shown, e.g. "(max-width: 700px) 92vw, 360px". */
export function photo(url: string | null | undefined, sizes: string): { src?: string; srcSet?: string; sizes?: string } {
  if (!url) return {};
  if (!/^https:\/\/images\.unsplash\.com\/[^?]+\?.*\bw=\d+/.test(url)) return { src: url };
  const at = (w: number) => url.replace(/([?&])w=\d+/, `$1w=${w}`);
  return { sizes, srcSet: WIDTHS.map((w) => `${at(w)} ${w}w`).join(", "), src: at(800) };
}
export const CARD = "(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 380px";
export const THUMB = "120px";
