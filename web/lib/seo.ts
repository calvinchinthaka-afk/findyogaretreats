import type { Metadata } from "next";

// Titles and descriptions for Google: right length, cut at a word, never mid-sentence rubbish.
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/\s([.,;:!?])/g, "$1").trim();

/** Joins the parts that fit, in order, so the result stays within `max` and ends cleanly. */
export function describe(parts: (string | null | undefined | false)[], max = 158): string {
  let out = "";
  for (const p of parts) {
    const t = tidy(p || "");
    if (!t) continue;
    const s = /[.!?…”]$/.test(t) ? t : `${t}.`;
    if (!out) { out = s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/[,;:.–-]+$/, "")}…`; continue; }
    if (out.length + 1 + s.length <= max) out += ` ${s}`;
  }
  return out;
}

/** Adds the site name only when there is room for it. */
export const withBrand = (title: string, brand = " | FindYogaRetreats", max = 60) => (title.length + brand.length <= max ? title + brand : title);

const SHARE_PHOTO = { url: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&h=630&q=75", width: 1200, height: 630, alt: "Woman practising yoga at sunset" };

/** What a shared link shows. A page's own details replace the whole set in Next, so every page builds it here:
 *  site name, language, its own address ("./") and a photo are always there. */
export function shared(own: { type?: "website" | "article" | "profile"; title?: string; description?: string; images?: (string | null | undefined)[]; publishedTime?: string; modifiedTime?: string } = {}): Metadata["openGraph"] {
  const images = (own.images ?? []).filter((x): x is string => !!x);
  return { siteName: "FindYogaRetreats", locale: "en_GB", type: "website", url: "./", ...own, images: images.length ? images : [SHARE_PHOTO] };
}

/** "2:00 PM" → "2pm", "9.30 am" → "9.30am". Anything else is left as the host wrote it. */
export function britishTime(t: string): string {
  return t.replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\.?(?=\W|$)/gi, (_, h: string, m: string | undefined, x: string) => `${Number(h)}${m && m !== "00" ? `.${m}` : ""}${x.toLowerCase()}m`);
}
