// Social pages for hosts and teachers. Only a person's own page on these five sites, never a website,
// a shop or a "link in bio" page, so guests aren't sent somewhere else to book.
export type SocialKey = "instagram" | "youtube" | "facebook" | "tiktok" | "pinterest";
export type Social = Partial<Record<SocialKey, string>>;
type Rule = { label: string; icon: string; host: RegExp; path: RegExp; name: RegExp; url: (name: string) => string; not?: string[]; example: string };

export const SOCIAL: Record<SocialKey, Rule> = {
  instagram: { label: "Instagram", icon: "ig", host: /^(www\.|m\.)?instagram\.com$/, path: /^\/([\w.]{1,30})\/?$/, name: /^[\w.]{1,30}$/, url: (n) => `https://www.instagram.com/${n}/`, not: ["p", "reel", "reels", "explore", "stories", "accounts"], example: "https://www.instagram.com/yourname" },
  youtube: { label: "YouTube", icon: "yt", host: /^(www\.|m\.)?youtube\.com$/, path: /^\/(@[\w.-]{3,30}|channel\/UC[\w-]{22}|c\/[\w-]{1,60}|user\/\w{1,60})\/?$/, name: /^[\w.-]{3,30}$/, url: (n) => `https://www.youtube.com/@${n}`, example: "https://www.youtube.com/@yourchannel" },
  facebook: { label: "Facebook", icon: "fb", host: /^(www\.|m\.|web\.)?facebook\.com$/, path: /^\/([\w.-]{3,60})\/?$/, name: /^[\w.-]{3,60}$/, url: (n) => `https://www.facebook.com/${n}`, not: ["events", "groups", "watch", "marketplace", "share", "sharer", "sharer.php", "profile.php", "login", "l.php", "story.php"], example: "https://www.facebook.com/yourpage" },
  tiktok: { label: "TikTok", icon: "tiktok", host: /^(www\.|m\.)?tiktok\.com$/, path: /^\/@([\w.]{2,24})\/?$/, name: /^[\w.]{2,24}$/, url: (n) => `https://www.tiktok.com/@${n}`, example: "https://www.tiktok.com/@yourname" },
  pinterest: { label: "Pinterest", icon: "pinterest", host: /^(www\.|[a-z]{2}\.)?pinterest\.(com|co\.uk|es|fr|de|it|pt|ie|at|ch)$/, path: /^\/([\w-]{3,30})\/?$/, name: /^[\w-]{3,30}$/, url: (n) => `https://www.pinterest.com/${n}/`, not: ["pin", "search", "ideas", "login"], example: "https://www.pinterest.com/yourname" },
};
export const SOCIAL_KEYS = Object.keys(SOCIAL) as SocialKey[];

/** "@name", "name" or a full address → the one tidy address, or null if it isn't that person's own page. */
export function socialUrl(key: SocialKey, value: string): string | null {
  const v = value.trim(), r = SOCIAL[key];
  if (!v) return null;
  if (!/[/:]/.test(v) && !/\.(com|co|uk|net|org|io|me)$/i.test(v)) {
    const name = v.replace(/^@/, "");
    return r.name.test(name) && !r.not?.includes(name.toLowerCase()) ? r.url(name) : null;
  }
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.port || !r.host.test(u.hostname.toLowerCase())) return null;
  const m = u.pathname.match(r.path);
  if (!m || r.not?.includes(m[1].toLowerCase())) return null;
  return key === "youtube" ? `https://www.youtube.com/${m[1]}` : r.url(m[1]);
}

/** Reads the `social_…` boxes. The first one that isn't right comes back as a message. */
export function socialFromForm(f: FormData): { social: Social; error?: string } {
  const social: Social = {};
  for (const k of SOCIAL_KEYS) {
    const raw = String(f.get(`social_${k}`) ?? "").trim().slice(0, 300);
    if (!raw) continue;
    const url = socialUrl(k, raw);
    if (!url) return { social: {}, error: `Please check the ${SOCIAL[k].label} link. It should be your own page, like ${SOCIAL[k].example}.` };
    social[k] = url;
  }
  return { social };
}

/** What visitors see: checked again, so nothing odd in the database can become a link. */
export const shownSocial = (s: Social | null | undefined): { key: SocialKey; label: string; icon: string; url: string }[] =>
  SOCIAL_KEYS.flatMap((key) => { const url = typeof s?.[key] === "string" ? socialUrl(key, s[key]!) : null; return url ? [{ key, label: SOCIAL[key].label, icon: SOCIAL[key].icon, url }] : []; });
