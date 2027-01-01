"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { twoStepChanged } from "@/app/actions/auth";

type Phone = { id: string; name: string; added: string };
type NewPhone = { id: string; qr: string; secret: string };

const WRONG = "That code didn’t work. Codes change every 30 seconds, so try the newest one.";

/** The six-digit box. Phones offer a number pad, and password managers can fill it in. */
function Code({ busy, label, onCode }: { busy: boolean; label: string; onCode: (code: string) => void }) {
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); onCode(String(new FormData(e.currentTarget).get("code")).replace(/\D/g, "")); }}>
      <div className="fld"><label htmlFor="code">6-digit code</label><input id="code" name="code" className="code-box" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus /></div>
      <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Checking…" : label}</button>
    </form>
  );
}

/** Two-step login for staff: set up a phone the first time, then ask for its code at each sign-in. "manage" adds or removes phones. */
export function TwoStep({ next, manage = false }: { next: string; manage?: boolean }) {
  const [phones, setPhones] = useState<Phone[] | null>(null), [fresh, setFresh] = useState<NewPhone | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [note, setNote] = useState("");

  async function load() {
    const { data, error } = await createClient().auth.mfa.listFactors();
    if (error) { setErr("We couldn’t load your two-step login. Refresh the page and try again."); return; }
    setPhones(data.totp.map((f) => ({ id: f.id, name: f.friendly_name || "Phone", added: f.created_at })));
  }
  useEffect(() => { void load(); }, []);

  async function start() {
    setBusy(true); setErr(""); setNote("");
    const { mfa } = createClient().auth, { data: all } = await mfa.listFactors();
    // Clear away any set-up that was started and never finished.
    for (const f of (all?.all ?? []).filter((x) => x.status === "unverified")) await mfa.unenroll({ factorId: f.id });
    const { data, error } = await mfa.enroll({ factorType: "totp", issuer: "FindYogaRetreats", friendlyName: `Phone ${(all?.totp.length ?? 0) + 1}, added ${new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` });
    if (error) setErr("We couldn’t start. Please try again."); else setFresh({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setBusy(false);
  }
  async function check(ids: string[], code: string, added: boolean) {
    setBusy(true); setErr("");
    for (const factorId of ids) {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
      if (error) { if (error.status === 429) { setErr("Too many tries. Wait a minute, then try again."); setBusy(false); return; } continue; }
      if (added) await twoStepChanged(true);
      if (!manage) { window.location.assign(next); return; }
      setFresh(null); setNote("Phone added."); await load(); setBusy(false); return;
    }
    setErr(WRONG); setBusy(false);
  }
  async function remove(id: string) {
    setBusy(true); setErr("");
    const { error } = await createClient().auth.mfa.unenroll({ factorId: id });
    if (error) setErr("We couldn’t remove that phone. Please try again."); else { await twoStepChanged(false); setNote("Phone removed."); await load(); }
    setBusy(false);
  }

  const bad = err && <p className="notice error" role="alert">{err}</p>;
  if (fresh) return (
    <div className="stack">
      <ol className="two-step-list">
        <li>Open an authenticator app on your phone. Google Authenticator and Microsoft Authenticator are free, and Apple’s Passwords app works too.</li>
        <li>Choose “Add” and scan this square.<br /><img src={fresh.qr} width={200} height={200} className="two-step-qr" alt="Square code to scan with your authenticator app" /></li>
        <li>Type the 6-digit code it shows.</li>
      </ol>
      <details className="small"><summary>Can’t scan it?</summary><p>Type this key into the app instead: <b className="two-step-key">{fresh.secret.match(/.{1,4}/g)?.join(" ")}</b></p></details>
      {bad}<Code busy={busy} label="Turn on two-step login" onCode={(c) => check([fresh.id], c, true)} />
    </div>
  );
  if (!phones) return bad || <p className="muted" role="status">One moment…</p>;
  if (manage && phones.length) return (
    <div className="stack">
      {note && <p className="notice" role="status">{note}</p>}{bad}
      <ul className="two-step-phones">{phones.map((x) => <li key={x.id}><span>{x.name}</span>{phones.length > 1 && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => remove(x.id)}>Remove</button>}</li>)}</ul>
      {phones.length === 1 && <p className="small muted">To change phones, add the new one first, then remove this one.</p>}
      <div className="row"><button type="button" className="btn btn-primary" disabled={busy} onClick={start}>Add another phone</button><a className="btn btn-outline" href={next}>Done</a></div>
    </div>
  );
  if (phones.length) return <div className="stack"><p className="muted">Open your authenticator app and type the code for FindYogaRetreats.</p>{bad}<Code busy={busy} label="Continue" onCode={(c) => check(phones.map((x) => x.id), c, false)} /><p className="small muted">Lost your phone? Ask another admin to reset your two-step login.</p></div>;
  return <div className="stack"><p className="muted">Our team can see private messages and bookings, so a password alone isn’t enough. Set this up once. After that, you’ll type a code from your phone each time you sign in.</p>{bad}<button type="button" className="btn btn-primary" disabled={busy} onClick={start}>Set it up</button></div>;
}
