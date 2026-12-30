import { SOCIAL, SOCIAL_KEYS, type Social } from "@/lib/social.ts";

/** The five social boxes, shared by the host profile and the teacher pages. */
export function SocialFields({ initial, prefix }: { initial?: Social | null; prefix: string }) {
  return (
    <fieldset className="wiz-plain stack">
      <legend className="media-legend">Social pages (optional)</legend>
      <p className="hint" style={{ margin: 0 }}>Your own pages only. Guests see them on this page. Websites and “link in bio” pages aren’t allowed, and please don’t use them to take bookings.</p>
      <div className="form-grid">{SOCIAL_KEYS.map((k) => (
        <div key={k} className="fld"><label htmlFor={`${prefix}_${k}`}>{SOCIAL[k].label}</label><input id={`${prefix}_${k}`} name={`social_${k}`} maxLength={300} defaultValue={initial?.[k] ?? ""} placeholder={k === "youtube" || k === "tiktok" || k === "instagram" ? "@yourname" : SOCIAL[k].example} autoCapitalize="none" spellCheck={false} /></div>
      ))}</div>
    </fieldset>
  );
}
