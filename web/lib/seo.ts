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
export const withBrand = (title: string, brand = " | FindYogaRetreats", max = 62) => (title.length + brand.length <= max ? title + brand : title);

/** "2:00 PM" → "2pm", "9.30 am" → "9.30am". Anything else is left as the host wrote it. */
export function britishTime(t: string): string {
  return t.replace(/\b(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m\.?(?=\W|$)/gi, (_, h: string, m: string | undefined, x: string) => `${Number(h)}${m && m !== "00" ? `.${m}` : ""}${x.toLowerCase()}m`);
}
