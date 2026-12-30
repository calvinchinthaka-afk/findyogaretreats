"use client";
import { F, Rows } from "./EditorParts";
import { MAX_PROGRAMMES, PROGRAMME_KINDS, type Programme } from "@/lib/programmes.ts";

type Row = { name: string; kind: string; length: string; about: string };

/** Classes, workshops and courses on a teacher page. */
export function ProgrammesEditor({ initial, own }: { initial: Programme[]; own: boolean }) {
  return (
    <fieldset className="wiz-plain stack">
      <legend className="media-legend">Classes and programmes (optional)</legend>
      <p className="hint" style={{ margin: 0 }}>What {own ? "you teach" : "they teach"} besides retreats, such as a weekly class or a course. Up to {MAX_PROGRAMMES}. No prices, links or contact details.</p>
      <Rows<Row> initial={initial.map((p) => ({ name: p.name, kind: p.kind, length: p.length ?? "", about: p.about ?? "" }))} blank={{ name: "", kind: "class", length: "", about: "" }} add="Add another" render={(r, set) => (
        <div className="room-edit">
          <div className="form-grid">
            <F label="Name"><input name="prog_name" maxLength={100} value={r.name} onChange={(e) => set("name", e.target.value)} placeholder="Morning Hatha" /></F>
            <F label="Kind"><select name="prog_kind" value={r.kind} onChange={(e) => set("kind", e.target.value)}>{Object.entries(PROGRAMME_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>
            <F label="How long or how often"><input name="prog_length" maxLength={60} value={r.length} onChange={(e) => set("length", e.target.value)} placeholder="Tuesdays, 75 minutes" /></F>
          </div>
          <F label="About it"><textarea name="prog_about" maxLength={600} value={r.about} onChange={(e) => set("about", e.target.value)} placeholder="What people practise and who it suits." /></F>
        </div>
      )} />
    </fieldset>
  );
}
