import "server-only";
import { admin } from "./supabase/server";
import { slugify } from "./format";
import { langCode } from "./languages.ts";
import { mediaFromForm, type TeacherMedia } from "./teacher-media.ts";
import { programmesFromForm, type Programme } from "./programmes.ts";
import { socialFromForm, type Social } from "./social.ts";
import { scanFields } from "./scan.ts";
import { isPhotoUrl } from "./retreat-details.ts";

type Cert = { name: string; body?: string; verified?: boolean };
type Fields = {
  display_name: string; styles: string[]; location: string | null; country: string | null; expertise: string[]; tagline: string | null; years_teaching: number | null; languages: string[];
  certifications: Cert[]; story: Record<string, string>; photo_url: string | null; media: TeacherMedia; programmes: Programme[]; social: Social;
};
const STORY = ["started", "why", "inspires", "style", "suits", "take_home", "fun_fact"];

/** Reads the teacher page form. The first thing that isn't right comes back as a message. */
export function readTeacherForm(f: FormData, fallbackName: string, oldCerts?: Cert[] | null): { ok: true; fields: Fields } | { ok: false; error: string } {
  const str = (k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;
  const csv = (k: string) => (str(k, 300) ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12);
  const { media, error: badVideo } = mediaFromForm(f);
  if (badVideo) return { ok: false, error: badVideo };
  const { social, error: badSocial } = socialFromForm(f);
  if (badSocial) return { ok: false, error: badSocial };
  const display_name = str("display_name", 120) ?? fallbackName;
  if (display_name.length < 2) return { ok: false, error: "Please add the teacher’s name." };
  const languages = [...new Set(csv("languages").map((x) => langCode(x.slice(0, 40))))];
  const photo = str("teacher_photo");
  const fields: Fields = {
    display_name, styles: csv("styles"), location: str("teacher_location", 120), country: str("teacher_country", 80), expertise: csv("expertise"), tagline: str("tagline", 160),
    years_teaching: Math.min(70, Math.max(0, Math.round(Number(f.get("years_teaching"))))) || null, languages: languages.length ? languages : ["en"],
    // Keep what our team has recorded about each certificate.
    certifications: (str("certifications", 1000) ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((name) => oldCerts?.find((o) => o.name === name) ?? { name }),
    story: Object.fromEntries(STORY.map((k) => [k, str(`story_${k}`, 1500)]).filter((x): x is [string, string] => !!x[1])),
    photo_url: isPhotoUrl(photo) ? photo : null, media, programmes: programmesFromForm(f), social,
  };
  const found = scanFields({ name: display_name, story: Object.values(fields.story).join("\n"), tagline: fields.tagline, location: fields.location, expertise: fields.expertise, programmes: fields.programmes.flatMap((p) => [p.name, p.length ?? "", p.about ?? ""]) });
  if (found.length) return { ok: false, error: `Please remove contact details or links (${found.map((x) => x.match).join(", ")}). Guests message you through FindYogaRetreats. Social pages have their own boxes.` };
  return { ok: true, fields };
}

export async function newTeacherSlug(name: string): Promise<string> {
  const base = slugify(name) || "teacher";
  for (let n = 1, slug = base; ; slug = `${base}-${++n}`) if (!(await admin().from("teachers").select("id").eq("slug", slug).maybeSingle()).data) return slug;
}
