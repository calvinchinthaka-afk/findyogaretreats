import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { DocumentUpload } from "@/components/EditorParts";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { CHECKS, currentChecks, latestByType } from "@/lib/verification";
import { submitDocument, requestVenueCall } from "@/app/actions/host";
import { longDate } from "@/lib/format";
import type { Verification } from "@/lib/types";

export const metadata = { title: "Verification | FindYogaRetreats", robots: { index: false } };

export default async function HostVerification({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/verification");
  const sp = await searchParams;
  const { data } = await admin().from("verifications").select("*").eq("host_id", v.host.id);
  const latest = latestByType((data ?? []) as Verification[]);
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
          {sp.error && <p className="notice error">{sp.error}</p>}
          <div className="meter" style={{ marginBottom: 6 }}><i style={{ width: `${done * 20}%` }} /></div>
          <p className="small muted">{done} of 5 checks passed. Guests can tap your verified tick to see exactly what we checked.</p>
          <h2 className="visually-hidden">The five checks</h2>
          {CHECKS.map((c) => {
            const x = latest[c.type];
            return (
              <div key={c.type} className="panel stack mt-1">
                <div className="row between"><h3 style={{ margin: 0 }}>{c.title}</h3>{x ? <StatusBadge status={x.status === "passed" ? "verified" : x.status === "failed" ? "rejected" : "pending"} /> : <span className="badge">Not started</span>}</div>
                <p className="muted" style={{ margin: 0 }}>{c.how}</p>
                {x?.note && x.status === "failed" && <p className="notice error">{x.note}</p>}
                {x?.status === "pending" && now[c.type]?.status === "passed" && <p className="small">We’re checking your new document. The one we already passed still counts until it expires.</p>}
                {x?.expires_at && <p className="small">Expires {longDate(x.expires_at)}</p>}
                {c.byStripe && x?.status !== "passed" && <a className="btn btn-outline btn-sm" href="/host/payouts" style={{ justifySelf: "start" }}>Set up payouts with Stripe</a>}
                {c.upload && x?.status !== "pending" && (
                  <form action={submitDocument} className="stack">
                    <input type="hidden" name="type" value={c.type} />
                    <DocumentUpload userId={v.id} type={c.type} />
                    {c.type === "insurance" && <div className="fld"><label htmlFor={`exp-${c.type}`}>Expiry date</label><input id={`exp-${c.type}`} name="expires_at" type="date" required /></div>}
                    {c.type === "certificate" && <div className="fld"><label htmlFor="note">Register and number (e.g. Yoga Alliance RYT-200, ID 123456)</label><input id="note" name="note" /></div>}
                    <button className="btn btn-dark btn-sm" type="submit" style={{ justifySelf: "start" }}>Send for checking</button>
                  </form>
                )}
                {c.type === "venue_call" && (!x || x.status === "failed") && (
                  <form action={requestVenueCall} className="stack">
                    <div className="fld"><label htmlFor="vc">Good times for a 15-minute call (your time zone)</label><input id="vc" name="note" placeholder="Weekday mornings, UK time" /></div>
                    <button className="btn btn-dark btn-sm" type="submit" style={{ justifySelf: "start" }}>Request a venue call</button>
                  </form>
                )}
              </div>
            );
          })}
        </main>
      </div>
    </Shell>
  );
}
