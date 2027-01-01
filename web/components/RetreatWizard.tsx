"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveBookingRules, saveDates, saveOpenCalendar, saveRetreat, saveRoomOptions, type SaveResult } from "@/app/actions/host";
import { DatesEditor, OpenCalendarEditor, PhotoContext, RoomOptionsEditor, RulesEditor, type OptRow } from "./EditorParts";
import { PageSteps } from "./PageSteps";
import { TeacherLinks } from "./TeacherLinks";
import type { TeamTeacher } from "@/lib/team-teachers";
import { ListingScore } from "./ListingScore";
import { contentFromForm, isPublished, scanContent, submitProblems } from "@/lib/retreat-form";
import type { TeamMember } from "@/lib/retreat-details";
import type { RetreatWithParts } from "@/lib/retreats";
import type { RetreatContent, RoomOption, Venue } from "@/lib/types";

const PAGE = [["basics", "Basics"], ["about", "About and who it suits"], ["photos", "Photos"], ["included", "What’s included"], ["programme", "Programme"], ["food", "Food and drink"], ["team", "Team"], ["location", "Location"], ["travel", "Getting there"], ["questions", "Guest questions"], ["booking", "How guests book"]] as const;
const LIVE = [["rooms", "Rooms"], ["dates", "Dates and prices"], ["extras", "Extras and rules"]] as const;
const STEPS: (readonly [string, string])[] = [...PAGE, ...LIVE, ["send", "Check and send"]];
type LiveKey = "rooms" | "dates" | "open" | "extras";
const stepOf = (k: LiveKey) => (k === "open" ? "dates" : k);

const serial = (f: HTMLFormElement) => JSON.stringify([...new FormData(f).entries()].filter(([, v]) => typeof v === "string"));
const goTo = (key: string) => { window.location.hash = `step-${key}`; };
const LOST = "We couldn’t reach the site. Check your connection and try again. Nothing you typed is lost.";

const optRow = (o: RoomOption): OptRow => ({ id: o.id, name: o.name, supplement: String(o.supplement_pence / 100), desc: o.description ?? "", kind: o.kind ?? "shared", bed: o.bed ?? "", sleeps: String(o.sleeps ?? 1), size: o.size_m2 ? String(o.size_m2) : "", features: (o.features ?? []).join("|"), photos: (o.photos ?? []).join("|"), quantity: o.quantity ? String(o.quantity) : "" });

/** Has the host put anything into this step yet? Only used for the ticks. */
function done(key: string, c: RetreatContent, r: RetreatWithParts): boolean {
  const d = c.details ?? {};
  switch (key) {
    case "basics": return !!(c.title && c.location && c.country && c.summary);
    case "about": return (c.description ?? "").length >= 100;
    case "photos": return c.images.length >= 5;
    case "included": return c.inclusions.length > 0;
    case "programme": return !!(d.program?.length || d.program_intro);
    case "food": return !!(d.food_about || d.meals?.length);
    case "team": return !!d.team?.length;
    case "location": return !!(d.location_about || d.facilities?.length);
    case "travel": return !!(d.airports?.length || d.transfers);
    case "questions": return !!d.faqs?.length;
    case "booking": return true;
    case "rooms": return r.room_options.some((o) => o.active);
    case "dates": return r.dates.some((x) => x.status === "open");
    case "extras": return !!(r.booking_options?.extras?.length || r.booking_options?.night || r.booking_options?.notice_days || r.booking_options?.moves);
    default: return false;
  }
}

export type WizardProps = {
  r: RetreatWithParts; content: RetreatContent; versionStatus: string | null; userId: string; venues: Venue[]; booked: Record<string, number>;
  typeLabels: Record<string, string>; minDep: number; gallery: string[]; savedTeam: TeamMember[]; savedRooms: OptRow[]; teachers: TeamTeacher[];
};

export function RetreatWizard(p: WizardProps) {
  const { r } = p;
  const router = useRouter();
  const pageForm = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState("basics");
  const [content, setContent] = useState(p.content);
  const [days, setDays] = useState(String(p.content.days ?? 7));
  const [state, setState] = useState<{ kind: "idle" | "typing" | "saving" | "saved" | "error"; text?: string }>({ kind: "idle" });
  const [sent, setSent] = useState(false);
  const [dirty, setDirty] = useState<Partial<Record<LiveKey, boolean>>>({});
  const savedSerial = useRef<string | null>(null), lastSerial = useRef(""), failedSerial = useRef(""), saving = useRef(false);
  const reviewing = p.versionStatus === "in_review" || sent;

  // The address decides which step is open, so links, the back button and a refresh all work.
  useEffect(() => {
    const open = (first?: boolean) => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const el = id ? document.getElementById(id) : null;
      const key = el?.closest<HTMLElement>("[data-step]")?.dataset.step ?? (id ? null : "basics");
      if (!key) return;
      setStep(key);
      if (first && !id) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const field = el && !el.matches("[data-step]") ? el : null;
        (field ?? document.getElementById("wizTop"))?.scrollIntoView({ block: field ? "center" : "start" });
        (field ?? document.getElementById(`h-${key}`))?.focus({ preventScroll: true });
      }));
    };
    const onHash = () => open();
    open(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const save = useCallback(async (intent: "auto" | "save" | "submit"): Promise<boolean> => {
    const form = pageForm.current;
    if (!form || saving.current) return false;
    const now = serial(form);
    const f = new FormData(form);
    f.set("intent", intent);
    saving.current = true;
    setState({ kind: "saving" });
    let res: SaveResult;
    try { res = await saveRetreat(f); } catch { res = { ok: false, error: LOST }; }
    saving.current = false;
    if (res.ok) { savedSerial.current = now; setState({ kind: "saved", text: new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) }); if (intent === "save" && reviewing) { setSent(false); router.refresh(); } }
    else { failedSerial.current = now; setState({ kind: "error", text: res.error }); }
    return res.ok;
  }, [reviewing, router]);

  // Look for changes every couple of seconds. Save once the host has paused.
  useEffect(() => {
    const form = pageForm.current!;
    savedSerial.current ??= serial(form);
    lastSerial.current = serial(form);
    const t = setInterval(() => {
      const now = serial(form);
      const paused = now === lastSerial.current;
      if (!paused) setContent(contentFromForm(new FormData(form)));
      lastSerial.current = now;
      if (saving.current || now === savedSerial.current) return;
      if (!paused || reviewing) { setState((s) => (s.kind === "typing" ? s : { kind: "typing" })); return; }
      if (now !== failedSerial.current) void save("auto");
    }, 1500);
    return () => clearInterval(t);
  }, [save, reviewing]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (Object.values(dirty).some(Boolean) || (pageForm.current && savedSerial.current !== null && serial(pageForm.current) !== savedSerial.current)) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const i = STEPS.findIndex(([k]) => k === step);
  const isPage = i < PAGE.length;
  const mark = useCallback((k: LiveKey, v: boolean) => setDirty((d) => (!!d[k] === v ? d : { ...d, [k]: v })), []);
  const unsaved = (key: string) => (Object.keys(dirty) as LiveKey[]).some((k) => dirty[k] && stepOf(k) === key);
  const photos = useMemo(() => ({ userId: p.userId, retreat: r.slug, gallery: [...new Set([...content.images, ...(content.details?.food_photos ?? []), ...p.gallery])] }), [p.userId, r.slug, p.gallery, content.images, content.details?.food_photos]);
  const problems = submitProblems(content);
  const found = scanContent(content);
  const live = isPublished(r);
  const hostDates = r.dates.filter((d) => d.source !== "open");
  const label = (k: string) => STEPS.find(([x]) => x === k)![1];

  async function send() {
    if (await save("submit")) { setSent(true); router.refresh(); }
  }
  const status = state.kind === "saving" ? "Saving…" : state.kind === "saved" ? `Saved at ${state.text}` : state.kind === "typing" ? (reviewing ? "Not saved yet" : "Saving soon…") : state.kind === "error" ? "Not saved" : live ? "Changes are saved as a draft as you type" : "Saved as you type";

  return (
    <PhotoContext.Provider value={photos}>
      <div className="wizard" id="wizTop">
        <nav className="wiz-nav" aria-label="Steps">
          <div className="fld wiz-select"><label htmlFor="wizStep">Step {i + 1} of {STEPS.length}</label>
            <select id="wizStep" value={step} onChange={(e) => goTo(e.target.value)}>
              <optgroup label="Your page">{PAGE.map(([k, l]) => <option key={k} value={k}>{l}{done(k, content, r) ? " ✓" : ""}</option>)}</optgroup>
              <optgroup label="Rooms, dates and prices">{LIVE.map(([k, l]) => <option key={k} value={k}>{l}{unsaved(k) ? " (not saved)" : done(k, content, r) ? " ✓" : ""}</option>)}</optgroup>
              <option value="send">Check and send</option>
            </select>
          </div>
          <div className="wiz-list">
            {([["Your page", PAGE], ["Rooms, dates and prices", LIVE], ["Finish", [["send", "Check and send"]]]] as const).map(([group, items]) => (
              <div key={group}><h3>{group}</h3><ol>{items.map(([k, l]) => (
                <li key={k}><a href={`#step-${k}`} aria-current={step === k ? "step" : undefined}><i className={done(k, content, r) ? "on" : ""} aria-hidden="true">{done(k, content, r) ? "✓" : ""}</i><span>{l}{unsaved(k) && <small>Not saved</small>}</span>{done(k, content, r) && <span className="visually-hidden"> (filled in)</span>}</a></li>
              ))}</ol></div>
            ))}
          </div>
        </nav>

        <div className="wiz-main panel">
          <div hidden={step !== "team"}><TeacherLinks retreatId={r.id} initial={p.teachers} /></div>
          <form ref={pageForm} noValidate onSubmit={(e) => { e.preventDefault(); void save("save"); }}>
            <input type="hidden" name="id" value={r.id} />
            {reviewing && isPage && <p className="notice warn">Our team is checking this version. If you change something, press “Save changes”. That takes it back to a draft, so remember to send it again.</p>}
            <PageSteps c={p.content} venueId={r.venue_id} priceUrl={r.price_check_url ?? null} venues={p.venues} typeLabels={p.typeLabels} savedTeam={p.savedTeam} minDep={p.minDep} days={days} setDays={setDays} step={step} />
            {isPage && <>
              {state.kind === "error" && <p className="notice error mt-2" role="alert">{state.text}</p>}
              <div className="wiz-foot">
                {i > 0 && <button type="button" className="btn btn-outline" onClick={() => goTo(STEPS[i - 1][0])}>Back</button>}
                <span className="small muted" role="status">{status}</span>
                <button type="submit" className="btn btn-outline">Save changes</button>
                <button type="button" className="btn btn-dark" onClick={() => goTo(STEPS[i + 1][0])}>Next: {STEPS[i + 1][1]}</button>
              </div>
            </>}
          </form>

          <LiveStep k="rooms" step={step} title="Rooms" action={saveRoomOptions} id={r.id} mark={mark} button="Save rooms" stamp={JSON.stringify(r.room_options)}
            intro="Add every kind of room you offer: shared, private, dormitory, villa. Guests choose one when they book. Changes go live as soon as you save.">
            <RoomOptionsEditor initial={r.room_options.filter((o) => o.active).map(optRow)} saved={p.savedRooms} />
          </LiveStep>

          <section className="wiz-step" data-step="dates" id="step-dates" hidden={step !== "dates"} aria-labelledby="h-dates">
            <h2 id="h-dates" tabIndex={-1}>Dates and prices</h2>
            <p className="muted">Prices are per person, in pounds. Changes go live as soon as you save, for new bookings only.</p>
            <LiveForm k="dates" action={saveDates} id={r.id} mark={mark} button="Save dates" stamp={JSON.stringify([hostDates, p.booked])}>
              <h3 id="dates">Set dates</h3><p className="small muted" style={{ margin: 0 }}>For retreats that start on a fixed day. We email your followers about new ones.</p>
              <DatesEditor days={Number(days) || 1} initial={hostDates.map((d) => ({ id: d.id, start: d.start_date, end: d.end_date, capacity: String(d.capacity), price: String(d.price_pp_pence / 100), deposit: String(d.deposit_pp_pence / 100), status: d.status, booked: String(p.booked[d.id] ?? 0), early: d.early_price_pp_pence ? String(d.early_price_pp_pence / 100) : "", until: d.early_until ?? "", by: d.book_by ?? "" }))} />
            </LiveForm>
            <hr className="wiz-rule" />
            <LiveForm k="open" action={saveOpenCalendar} id={r.id} mark={mark} button="Save calendar" stamp={JSON.stringify(r.booking_options?.open ?? null)}>
              <h3>Open all year</h3><p className="small muted" style={{ margin: 0 }}>For places where guests can start on many days. You can use this together with set dates.</p>
              <OpenCalendarEditor open={r.booking_options?.open} days={r.days} />
            </LiveForm>
          </section>

          <LiveStep k="extras" step={step} title="Extras and rules" action={saveBookingRules} id={r.id} mark={mark} button="Save extras and rules" stamp={JSON.stringify({ ...r.booking_options, open: null })}
            intro="All of this is optional. Changes go live as soon as you save. Bookings already made don’t change.">
            <RulesEditor o={r.booking_options ?? {}} />
          </LiveStep>

          <section className="wiz-step stack" data-step="send" id="step-send" hidden={step !== "send"} aria-labelledby="h-send">
            <h2 id="h-send" tabIndex={-1}>Check and send</h2>
            <p className="muted" style={{ margin: 0 }}>Our team reads every listing, usually within 24 hours. {live ? "Guests keep seeing the current version until the new one is approved." : "Nobody can see your retreat until it’s approved."}</p>
            {problems.length > 0 && <div className="notice warn"><b>Before you can send it:</b><ul className="wiz-todo">{problems.map((x) => <li key={x.text}><a href={`#${x.field}`}>{x.text}</a></li>)}</ul></div>}
            {found.length > 0 && <div className="notice warn"><b>Please check:</b> contact details, links and health claims aren’t allowed. This may be one: {found.slice(0, 6).map((x) => `“${x.match}”`).join(", ")}.</div>}
            {(!r.dates.some((d) => d.status === "open") || !r.room_options.some((o) => o.active)) && <p className="notice">You can send it now, but guests can’t book until you add {[!r.dates.some((d) => d.status === "open") && "a date", !r.room_options.some((o) => o.active) && "a room choice"].filter(Boolean).join(" and ")}.</p>}
            {Object.values(dirty).some(Boolean) && <p className="notice warn">Not saved yet: {[...new Set((Object.keys(dirty) as LiveKey[]).filter((k) => dirty[k]).map((k) => label(stepOf(k))))].join(", ")}.</p>}
            <ListingScore r={r} content={content} />
            {state.kind === "error" && <p className="notice error" role="alert">{state.text}</p>}
            {reviewing && state.kind !== "typing" && <p className="notice" role="status"><b>Sent.</b> We’ll email you when it’s checked.</p>}
            <div className="wiz-foot">
              <button type="button" className="btn btn-outline" onClick={() => goTo("extras")}>Back</button>
              <a className="btn btn-outline" href={`/retreats/${r.slug}`} target="_blank">{live ? "See the live page" : "Preview the page"}</a>
              <button type="button" className="btn btn-primary" disabled={problems.length > 0 || state.kind === "saving"} onClick={send}>{state.kind === "saving" ? "Sending…" : live ? "Send changes for review" : "Send for review"}</button>
            </div>
          </section>
        </div>
      </div>
    </PhotoContext.Provider>
  );
}

type LiveProps = { k: LiveKey; action: (f: FormData) => Promise<SaveResult>; id: string; mark: (k: LiveKey, dirty: boolean) => void; button: string; stamp: string; children: React.ReactNode };

function LiveStep({ step, title, intro, ...p }: LiveProps & { step: string; title: string; intro: string }) {
  return (
    <section className="wiz-step" data-step={p.k} id={`step-${p.k}`} hidden={step !== p.k} aria-labelledby={`h-${p.k}`}>
      <h2 id={`h-${p.k}`} tabIndex={-1}>{title}</h2><p className="muted">{intro}</p>
      <LiveForm {...p} />
    </section>
  );
}

/** Rooms, dates, prices and rules reach guests straight away, so these are only ever saved by pressing the button. */
function LiveForm({ k, action, id, mark, button, stamp, children }: LiveProps) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [res, setRes] = useState<SaveResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const busy = saving || refreshing;
  const at = STEPS.findIndex(([x]) => x === stepOf(k));

  // `stamp` changes when the saved rows come back, which redraws the fields and starts from a clean slate.
  useEffect(() => {
    const el = form.current!;
    const clean = serial(el);
    mark(k, false);
    const t = setInterval(() => { if (!el.querySelector("fieldset[disabled]")) mark(k, serial(el) !== clean); }, 1000);
    return () => clearInterval(t);
  }, [stamp, k, mark]);

  async function submit(next: boolean) {
    const f = new FormData(form.current!);
    setSaving(true); setRes(null);
    let out: SaveResult;
    try { out = await action(f); } catch { out = { ok: false, error: LOST }; }
    setSaving(false); setRes(out);
    if (!out.ok) return;
    refresh(() => router.refresh());
    if (next) goTo(STEPS[at + 1][0]);
  }
  return (
    <form ref={form} noValidate className="stack" onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
      <input type="hidden" name="retreat_id" value={id} />
      <fieldset key={stamp} className="wiz-plain stack" disabled={busy}>{children}</fieldset>
      {res && !res.ok && <p className="notice error" role="alert">{res.error}</p>}
      {res?.ok && <p className="notice" role="status">Saved. {res.note}</p>}
      <div className="wiz-foot">
        {k !== "open" && <button type="button" className="btn btn-outline" onClick={() => goTo(STEPS[at - 1][0])}>Back</button>}
        <button type="submit" className="btn btn-outline" disabled={busy}>{busy ? "Saving…" : button}</button>
        {k !== "dates" && <button type="button" className="btn btn-dark" disabled={busy} onClick={() => submit(true)}>Save and continue</button>}
      </div>
    </form>
  );
}
