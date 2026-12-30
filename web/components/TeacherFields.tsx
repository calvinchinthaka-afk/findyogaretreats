import { PhotoPicker } from "./PhotoPicker";
import { WriteWithEmily } from "./WriteWithEmily";
import { TagsField, TownCountry } from "./Suggest";
import { TeacherMediaEditor } from "./TeacherMediaEditor";
import { SocialFields } from "./SocialFields";
import { ProgrammesEditor } from "./ProgrammesEditor";
import { langName } from "@/lib/teachers";
import { LANGUAGES } from "@/lib/languages";
import { STYLE_IDEAS } from "@/lib/retreat-details";
import type { Teacher } from "@/lib/types";

const STORY: [string, string, string][] = [
  ["started", "How did you start yoga?", "How did they start yoga?"], ["why", "Why do you teach?", "Why do they teach?"], ["inspires", "What inspires you?", "What inspires them?"],
  ["style", "Your style, and what’s different about it", "Their style, and what’s different about it"], ["suits", "Who are your retreats for?", "Who are their retreats for?"],
  ["take_home", "What do guests take home?", "What do guests take home?"], ["fun_fact", "A fun fact about you", "A fun fact about them"],
];

/** The teacher page form: for the host's own page, or for a teacher who works with them. */
export function TeacherFields({ t, userId, gallery, name, own }: { t?: Teacher | null; userId: string; gallery: string[]; name?: string; own: boolean }) {
  return (<>
    <div className="form-grid">
      <div className="fld"><label htmlFor="display_name">{own ? "Name on your teacher page" : "Teacher’s name"}</label><input id="display_name" name="display_name" required maxLength={120} defaultValue={t?.display_name ?? name ?? ""} /></div>
      <div className="fld"><label htmlFor="years_teaching">Years teaching</label><input id="years_teaching" name="years_teaching" type="number" min={0} max={70} defaultValue={t?.years_teaching ?? ""} /></div>
      <div className="fld"><label htmlFor="expertise">Known for</label><input id="expertise" name="expertise" defaultValue={(t?.expertise ?? []).join(", ")} placeholder="Breathwork, back care" /></div>
      <TownCountry town={t?.location} country={t?.country} townName="teacher_location" countryName="teacher_country" />
    </div>
    <div className="fld"><label htmlFor="tagline">One line about {own ? "you" : "them"}</label><input id="tagline" name="tagline" maxLength={160} defaultValue={t?.tagline ?? ""} placeholder="Slow, breath-led Hatha for people who sit all day" /><span className="hint">Shown on the card in Find a teacher.</span></div>
    <TagsField id="teacher_styles" name="styles" label="Styles" initial={t?.styles ?? []} ideas={STYLE_IDEAS} placeholder="Hatha, Yin…" hint="Choose from the list, or type your own and press Enter." />
    <TagsField id="languages" name="languages" label={own ? "Languages you teach in" : "Languages they teach in"} initial={(t?.languages ?? ["en"]).map(langName)} ideas={Object.values(LANGUAGES)} placeholder="English…" hint="Choose from the list, or type any other language and press Enter." />
    <div className="fld"><PhotoPicker name="teacher_photo" userId={userId} initial={t?.photo_url} label="Teacher photo" /></div>
    <TeacherMediaEditor userId={userId} gallery={gallery} initial={t?.media} />
    <ProgrammesEditor initial={t?.programmes ?? []} own={own} />
    <SocialFields initial={t?.social} prefix="t_social" />
    <div className="fld"><label htmlFor="certifications">Certificates (one per line)</label><textarea id="certifications" name="certifications" defaultValue={(t?.certifications ?? []).map((c) => c.name).join("\n")} placeholder="Yoga Alliance RYT-500" />
      {!own && <span className="hint">They show as “not checked yet” until our team has checked them. Your own certificate and insurance checks don’t count for other teachers.</span>}</div>
    {STORY.map(([k, you, them]) => { const q = own ? you : them; return <div key={k} className="fld"><label htmlFor={`story_${k}`}>{q}</label><textarea id={`story_${k}`} name={`story_${k}`} defaultValue={t?.story?.[k] ?? ""} /><WriteWithEmily target={`story_${k}`} field="teacher_story" hint={q} /></div>; })}
  </>);
}
