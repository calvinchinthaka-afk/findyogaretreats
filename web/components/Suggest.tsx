"use client";
import { useEffect, useId, useRef, useState } from "react";

export type Option = { key: string; text: string; note?: string };
type BoxProps = {
  id?: string; name?: string; value: string; onChange: (v: string) => void; onPick: (key: string) => void; options: Option[];
  placeholder?: string; maxLength?: number; required?: boolean; foot?: React.ReactNode; onEnter?: () => void; onLeave?: () => void; onBack?: () => void; "aria-describedby"?: string;
};

/** A text box with suggestions underneath. Anything can be typed; the list only helps. */
export function SuggestBox({ value, onChange, onPick, options, foot, onEnter, onLeave, onBack, ...input }: BoxProps) {
  const auto = useId();
  const id = input.id ?? auto;
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const list = useRef<HTMLUListElement>(null);
  const show = open && options.length > 0;
  const active = show && at < options.length ? at : -1;
  useEffect(() => { if (active >= 0) list.current?.children[active]?.scrollIntoView({ block: "nearest" }); }, [active]);
  const pick = (o: Option) => { onPick(o.key); setOpen(false); setAt(-1); };
  return (
    <div className="suggest">
      <input {...input} id={id} type="text" role="combobox" autoComplete="off" aria-autocomplete="list" aria-expanded={show} aria-controls={`${id}-list`} aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
        value={value} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { onChange(e.target.value); setOpen(true); setAt(-1); }}
        onBlur={() => { setOpen(false); setAt(-1); onLeave?.(); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); if (options.length) setAt((n) => (e.key === "ArrowDown" ? (n + 1) % options.length : (n <= 0 ? options.length : n) - 1)); }
          else if (e.key === "Enter") { if (active >= 0) { e.preventDefault(); pick(options[active]); } else if (onEnter) { e.preventDefault(); onEnter(); } }
          else if (e.key === "Escape" && show) { e.preventDefault(); setOpen(false); }
          else if (e.key === "Backspace" && !value) onBack?.();
        }} />
      {/* Keeping the focus in the box lets a tap on a suggestion count before the list closes. */}
      <div className="suggest-pop" hidden={!show} onMouseDown={(e) => e.preventDefault()}>
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Suggestions">
          {options.map((o, i) => <li key={o.key} id={`${id}-o${i}`} role="option" aria-selected={i === active} onClick={() => pick(o)}>{o.text}{o.note && <small>{o.note}</small>}</li>)}
        </ul>
        {foot}
      </div>
      <span className="visually-hidden" role="status">{show ? `${options.length} suggestion${options.length === 1 ? "" : "s"}` : ""}</span>
    </div>
  );
}

const starts = (x: string, q: string) => x.toLowerCase().startsWith(q);
/** Ideas that match what is typed, best first. */
export const matching = (ideas: string[], q: string) => {
  const t = q.trim().toLowerCase();
  return t ? ideas.filter((x) => x.toLowerCase().includes(t)).sort((a, b) => Number(starts(b, t)) - Number(starts(a, t))) : ideas;
};

/** Several answers in one field: pick from the list or type your own. Sent as "one, two, three". */
export function TagsField({ id, name, label, hint, initial, ideas, max = 12, placeholder }: { id: string; name: string; label: string; hint?: string; initial: string[]; ideas: string[]; max?: number; placeholder?: string }) {
  const [tags, setTags] = useState(initial);
  const [text, setText] = useState("");
  const has = (x: string, all = tags) => all.some((t) => t.toLowerCase() === x.toLowerCase());
  function add(raw: string) {
    setTags((all) => {
      const next = [...all];
      for (const part of raw.split(",")) {
        const t = part.trim().slice(0, 60);
        if (t && !has(t, next) && next.length < max) next.push(ideas.find((x) => x.toLowerCase() === t.toLowerCase()) ?? t);
      }
      return next;
    });
    setText("");
  }
  const left = matching(ideas.filter((x) => !has(x)), text);
  const typed = text.trim();
  const options: Option[] = left.map((x) => ({ key: x, text: x }));
  if (typed && !has(typed) && !ideas.some((x) => x.toLowerCase() === typed.toLowerCase())) options.push({ key: typed, text: `Add “${typed}”` });
  return (
    <div className="fld"><label htmlFor={id}>{label}</label>
      <input type="hidden" name={name} value={tags.join(", ")} />
      {tags.length > 0 && <ul className="tags">{tags.map((t) => <li key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => setTags((all) => all.filter((x) => x !== t))}>×</button></li>)}</ul>}
      {tags.length < max && <SuggestBox id={id} value={text} placeholder={placeholder} aria-describedby={`${id}-hint`} options={options} onPick={add} onEnter={() => add(text)} onLeave={() => { if (typed) add(text); }}
        onChange={(v) => (v.includes(",") ? add(v) : setText(v))} />}
      <span className="hint" id={`${id}-hint`}>{tags.length >= max ? `That’s the most you can add (${max}).` : hint}</span>
    </div>
  );
}

type Found = { countries: string[]; places: { town: string; region: string; country: string; tz: string }[] };
const NONE: Found = { countries: [], places: [] };
/** Looks places up on our own site shortly after the host stops typing. */
function useLookup(q: string, extra: string, on: boolean): Found {
  const [found, setFound] = useState<Found>(NONE);
  useEffect(() => {
    if (!on) return;
    const stop = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/places?q=${encodeURIComponent(q.trim().toLowerCase())}${extra}`, { signal: stop.signal }).then((r) => (r.ok ? r.json() : NONE)).then(setFound).catch(() => {});
    }, 180);
    return () => { clearTimeout(t); stop.abort(); };
  }, [q, extra, on]);
  return on ? found : NONE;
}
const Credit = () => <p className="suggest-foot">Place names from <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a></p>;

/** Town and country together: choosing a town fills in the country (and the time zone, where there is one). */
export function TownCountry({ town, country, townName = "location", countryName = "country", tzName, tz, label = "Town or area", required, onChange, children }: {
  town?: string | null; country?: string | null; townName?: string; countryName?: string | null; tzName?: string; tz?: string; label?: string; required?: boolean;
  onChange?: (v: { town: string; country: string }) => void; children?: React.ReactNode;
}) {
  const uid = useId();
  const ids = { town: townName === "location" ? "location" : `${uid}t`, country: countryName === "country" && townName === "location" ? "country" : `${uid}c` };
  const [v, setV] = useState({ town: town ?? "", country: country ?? "" });
  const [zone, setZone] = useState(tz ?? "");
  const [typing, setTyping] = useState<"" | "town" | "country">("");
  const set = (next: typeof v) => { setV(next); onChange?.(next); };
  const single = countryName === null;
  const t = useLookup(v.town, v.country ? `&country=${encodeURIComponent(v.country)}` : "", typing === "town" && v.town.trim().length > 1);
  const c = useLookup(v.country, "&kind=country", typing === "country");
  const towns: Option[] = [
    ...t.places.map((p, i) => ({ key: `p${i}`, text: [p.town, p.region].filter(Boolean).join(", "), note: p.country })),
    ...t.countries.map((n) => ({ key: `c${n}`, text: n, note: "Country" })),
  ];
  function pickTown(key: string) {
    setTyping("");
    if (key[0] === "c") { set(single ? { town: key.slice(1), country: "" } : { town: "", country: key.slice(1) }); return; }
    const p = t.places[Number(key.slice(1))];
    const name = [p.town, p.region].filter(Boolean).join(", ");
    set(single ? { town: `${name}, ${p.country}`, country: "" } : { town: name, country: p.country });
    if (tzName) setZone(p.tz);
  }
  return (<>
    <div className="fld"><label htmlFor={ids.town}>{label}</label>
      <SuggestBox id={ids.town} name={townName} maxLength={120} placeholder={single ? "Ubud, Bali, Indonesia" : "Ubud, Bali"} value={v.town} options={towns} onPick={pickTown} foot={<Credit />} aria-describedby={`${ids.town}-hint`}
        onChange={(x) => { setTyping("town"); set({ ...v, town: x }); }} />
      <span className="hint" id={`${ids.town}-hint`}>Start typing and choose from the list, or type your own.</span></div>
    {!single && <div className="fld"><label htmlFor={ids.country}>Country</label>
      <SuggestBox id={ids.country} name={countryName} maxLength={80} required={required} placeholder="Indonesia" value={v.country} options={c.countries.map((n) => ({ key: n, text: n }))} onPick={(n) => { setTyping(""); set({ ...v, country: n }); }}
        onChange={(x) => { setTyping("country"); set({ ...v, country: x }); }} /></div>}
    {tzName && <div className="fld"><label htmlFor={`${uid}z`}>Time zone</label><input id={`${uid}z`} name={tzName} value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Europe/Lisbon" /><span className="hint">Filled in when you choose a town. Retreat times are always shown in the venue’s time.</span></div>}
    {children}
  </>);
}
