import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentUpload } from "@/components/EditorParts";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { CHECKS, currentChecks, latestByType } from "@/lib/verification";
import { submitDocument, requestVenueCall } from "@/app/actions/host";
import { longDate, today } from "@/lib/format";
import { checkLine, INSURANCES, REGISTERS } from "@/lib/registers";
import type { Verification } from "@/lib/types";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Verification | FindYogaRetreats", robots: { index: false } };

/** One document with the facts our team checks it against. */
function DocForm({ userId, type }: { userId: string; type: "certificate" | "insurance" | "other_insurance" | string }) {
  const id = (k: string) => `${type}-${k}`;
  return (
    <form action={submitDocument} className="stack">
      <input type="hidden" name="type" value={type} />
      {type === "other_insurance" && <div className="fld"><label htmlFor={id("kind")}>Which insurance?</label><select id={id("kind")} name="kind" required defaultValue=""><option value="" disabled>Choose one</option>{INSURANCES.map((x) => <option key={x}>{x}</option>)}</select></div>}
      <DocumentUpload userId={userId} type={type} />
      {type === "certificate" ? <>
        <div className="form-grid">
          <div className="fld"><label htmlFor={id("register")}>Which register are you on?</label><select id={id("register")} name="register" required defaultValue=""><option value="" disabled>Choose one</option>{Object.entries(REGISTERS).map(([k, r]) => <option key={k} value={k}>{r.name}</option>)}</select></div>
          <div className="fld"><label htmlFor={id("number")}>Registration number</label><input id={id("number")} name="number" maxLength={60} autoComplete="off" /></div>
        </div>
        <div className="fld"><label htmlFor={id("note")}>Anything that helps us find you (optional)</label><input id={id("note")} name="note" maxLength={300} placeholder="Level, school, or the name you’re listed under" /></div>
      </> : <div className="form-grid">
        <div className="fld"><label htmlFor={id("insurer")}>Insurer</label><input id={id("insurer")} name="insurer" maxLength={120} /></div>
        <div className="fld"><label htmlFor={id("policy")}>Policy number</label><input id={id("policy")} name="policy" maxLength={60} autoComplete="off" /></div>
        <div className="fld"><label htmlFor={id("starts")}>Starts</label><input id={id("starts")} name="starts" type="date" /></div>
        <div className="fld"><label htmlFor={id("ends")}>Ends</label><input id={id("ends")} name="expires_at" type="date" required min={today()} /></div>
      </div>}
      <button className="btn btn-dark btn-sm" type="submit" style={{ justifySelf: "start" }}>Send for checking</button>
    </form>
  );
}

export default async function HostVerification({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/verification");
  const sp = await searchParams;
  const { data } = await admin().from("verifications").select("*").eq("host_id", v.host.id);
  const latest = latestByType((data ?? []) as Verification[]);
  const others = ((data ?? []) as Verification[]).filter((x) => x.type === "other_insurance").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const now = currentChecks((data ?? []) as Verification[]);
  const done = CHECKS.filter((c) => now[c.type]?.status === "passed").length;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/verification" area="host" />
        <main>
          <div className="dash-top"><h1>Verification</h1><StatusBadge status={v.host.verification_status} /></div>
          {sp.welcome && <p className="notice"><b>Welcome!</b> Before your retreats go live we check five things. It usually takes a few days.</p>}
          {sp.sent && <p className="notice">Thanks, sent to our team.</p>}
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          <div className="meter" style={{ marginBottom: 6 }}><i style={{ width: `${done * 20}%` }} /></div>
          <p className="small muted">{done} of 5 checks passed. Guests can tap your verified tick to see exactly what we checked.</p>
          <h2 className="visually-hidden">The five checks</h2>
          {CHECKS.map((c) => {
            const x = latest[c.type];
            return (
              <div key={c.type} id={`check-${c.type}`} className="panel stack mt-1">
                <div className="row between"><h3 style={{ margin: 0 }}>{c.title}</h3>{x ? <StatusBadge status={x.status === "passed" ? "verified" : x.status === "failed" ? "rejected" : "pending"} /> : <span className="badge">Not started</span>}</div>
                <p className="muted" style={{ margin: 0 }}>{c.how}</p>
                {x?.note && x.status === "failed" && <p className="notice error">{x.note}</p>}
                {x?.status === "pending" && now[c.type]?.status === "passed" && <p className="small">We’re checking your new document. The one we already passed still counts until it expires.</p>}
                {x?.expires_at && <p className="small">Expires {longDate(x.expires_at)}</p>}
                {c.byStripe && x?.status !== "passed" && <a className="btn btn-outline btn-sm" href="/host/payouts" style={{ justifySelf: "start" }}>Set up payouts with Stripe</a>}
                {x?.details && checkLine(x.details) && <p className="small muted" style={{ margin: 0 }}>{checkLine(x.details)}</p>}
                {c.upload && x?.status !== "pending" && (x?.status === "passed"
                  ? <details className="day-card"><summary>Send a newer one</summary><div className="mt-1"><DocForm userId={v.id} type={c.type} /></div></details>
                  : <DocForm userId={v.id} type={c.type} />)}
                {c.type === "venue_call" && (!x || x.status === "failed") && (
                  <form action={requestVenueCall} className="stack">
                    <div className="fld"><label htmlFor="vc">Good times for a 15-minute call (your time zone)</label><input id="vc" name="note" placeholder="Weekday mornings, UK time" /></div>
                    <button className="btn btn-dark btn-sm" type="submit" style={{ justifySelf: "start" }}>Request a venue call</button>
                  </form>
                )}
              </div>
            );
          })}
          <div id="check-other_insurance" className="panel stack mt-2">
            <h2 style={{ margin: 0 }}>Other insurance (optional)</h2>
            <p className="muted" style={{ margin: 0 }}>Travel, contents or anything else you hold. It isn’t needed to go live and guests don’t see it, but it helps our team know you.</p>
            {others.map((x) => (
              <div key={x.id} className="row between"><span><b>{checkLine({ kind: x.details?.kind ?? "Other" })}</b><br /><small className="muted">{[checkLine({ ...x.details, kind: undefined }), x.expires_at && `Ends ${longDate(x.expires_at)}`].filter(Boolean).join(" · ")}</small>{x.status === "failed" && x.note && <><br /><small>{x.note}</small></>}</span>
                {x.status === "passed" && x.expires_at && x.expires_at < today() ? <span className="badge amber">Out of date</span> : <StatusBadge status={x.status === "passed" ? "verified" : x.status === "failed" ? "rejected" : "pending"} />}</div>
            ))}
            <details className="day-card" open={sp.error && !others.length ? true : undefined}><summary>Add an insurance</summary><div className="mt-1"><DocForm userId={v.id} type="other_insurance" /></div></details>
          </div>
        </main>
      </div>
    </Shell>
  );
}
