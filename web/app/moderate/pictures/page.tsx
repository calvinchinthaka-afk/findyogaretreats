import { ModShell } from "@/components/ModShell";
import { RuleGroups } from "@/components/ModRules";
import { requireArea } from "@/lib/auth";
import { photo } from "@/lib/photo.ts";
import { KINDS, picturesToCheck } from "@/lib/picture-data";
import { PICTURE_REASONS } from "@/lib/moderator-rules.ts";
import { checkPictures } from "@/app/actions/pictures";

export const metadata = { title: "Pictures to check | FindYogaRetreats", robots: { index: false } };
const ERR: Record<string, string> = {
  own: "Those pictures are yours, so someone else on the team has to check them.",
  changed: "Those pictures have changed or someone else has checked them. Here’s the latest list.",
  reason: "Choose a reason before you take a picture down. Its owner will see it.",
  save: "The picture couldn’t be taken down. Please try again.",
};
const PAGE = 12;

export default async function ModPictures({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("hosts");
  const sp = await searchParams, all = await picturesToCheck(), list = all.slice(0, PAGE);
  return (
    <ModShell viewer={v} current="/moderate/pictures">
      <div className="dash-top"><h1>Pictures to check</h1></div>
      <p className="muted">New pictures on teacher pages, profiles and rooms. They’re already live, so check them often. Photos on a listing are checked with the listing.</p>
      {sp.done && <p className="notice" role="status">{sp.done === "down" ? "Taken down. Its owner has been told why." : "Checked. Thank you."}</p>}
      {sp.error && ERR[sp.error] && <p className="notice error" role="alert">{ERR[sp.error]}</p>}
      <div className="panel"><RuleGroups groups={["pictures", "teacher"]} folded /></div>
      {list.length ? list.map((o) => (
        <form key={o.kind + o.id} action={checkPictures} className="panel mt-2 stack">
          <input type="hidden" name="kind" value={o.kind} /><input type="hidden" name="id" value={o.id} />
          <div><h2 style={{ margin: 0 }}><a href={o.link} target="_blank">{o.kind === "guest" ? "A guest" : o.name}</a></h2><small className="muted">{KINDS[o.kind]}</small></div>
          <ul className="check-pics">{o.pictures.map((x, i) => (
            <li key={x.id}>
              <input type="hidden" name="seen" value={x.id} />
              <a href={x.url} target="_blank" aria-label={`Open picture ${i + 1} full size`}><img {...photo(x.url, "(max-width: 700px) 86vw, 340px")} alt={`Picture ${i + 1}`} loading="lazy" /></a>
              <label className="check"><input type="checkbox" name="bad" value={x.id} /> Take this one down</label>
            </li>
          ))}</ul>
          <div className="fld"><label htmlFor={`why-${o.id}`}>Reason, if you’re taking one down</label>
            <select id={`why-${o.id}`} name="reason" defaultValue=""><option value="">Choose a reason</option>{Object.entries(PICTURE_REASONS).map(([k, text]) => <option key={k} value={k}>{text}</option>)}</select></div>
          <button className="btn btn-dark" style={{ justifySelf: "start" }}>Save this check</button>
        </form>
      )) : <div className="panel mt-2"><p className="muted" style={{ margin: 0 }}>Nothing waiting. New pictures will show here.</p></div>}
      {all.length > PAGE && <p className="muted mt-2">{all.length - PAGE} more after these.</p>}
    </ModShell>
  );
}
