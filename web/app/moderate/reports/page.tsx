import { ModShell } from "@/components/ModShell";
import { RuleGroups } from "@/components/ModRules";
import { requireArea } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { markContact } from "@/app/actions/moderate";
import { fromText, REPORT_KINDS, REPORT_TOPIC } from "@/lib/report.ts";

export const metadata = { title: "Reports | FindYogaRetreats", robots: { index: false } };
const URGENT = [REPORT_KINDS.scam, REPORT_KINDS.unsafe];

export default async function ModReports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("messages");
  const sp = await searchParams, status = sp.status === "handled" ? "handled" : "new";
  const { data } = await admin().from("contact_messages").select("id, name, email, message, created_at").eq("topic", REPORT_TOPIC).eq("status", status).order("created_at", { ascending: false }).limit(200);
  // Scams and safety first, then newest.
  const list = (data ?? []).map((m) => ({ ...m, ...fromText(m.message as string) })).sort((a, b) => Number(URGENT.includes(b.reason)) - Number(URGENT.includes(a.reason)));
  return (
    <ModShell viewer={v} current="/moderate/reports">
      <div className="dash-top"><h1>Reports</h1><div className="chips"><a className={`chip${status === "new" ? " on" : ""}`} href="/moderate/reports">New</a><a className={`chip${status === "handled" ? " on" : ""}`} href="/moderate/reports?status=handled">Handled</a></div></div>
      <p className="muted">Sent from “Report a problem”. Never tell anyone who reported them. Reports about one Community post are on the <a href="/moderate/community" style={{ textDecoration: "underline" }}>Community</a> page.</p>
      {sp.done && <p className="notice" role="status">Saved.</p>}
      <div className="panel"><RuleGroups groups={["messages", "doubt"]} folded /></div>
      {list.length ? list.map((m) => (
        <div key={m.id} className="panel stack mt-2">
          <div className="row between"><h2 style={{ margin: 0, fontSize: 20 }}>{m.reason}</h2>{URGENT.includes(m.reason) && <span className="badge amber">Check first</span>}</div>
          <p style={{ whiteSpace: "pre-line", margin: 0, overflowWrap: "anywhere" }}>{m.what}</p>
          {m.page && <p style={{ margin: 0, overflowWrap: "anywhere" }}>Page: <a href={m.page} target="_blank" style={{ textDecoration: "underline" }}>{m.page}</a></p>}
          <p className="small muted" style={{ margin: 0, overflowWrap: "anywhere" }}>{new Date(m.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, from {m.name || "someone who gave no name"}{m.email && <> (<a href={`mailto:${m.email}?subject=${encodeURIComponent("Your report to FindYogaRetreats")}`}>{m.email}</a>)</>}</p>
          <form action={markContact}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value={status === "new" ? "handled" : "new"} /><button className="btn btn-dark btn-sm">{status === "new" ? "Mark as handled" : "Open again"}</button></form>
        </div>
      )) : <div className="panel mt-2"><p className="muted" style={{ margin: 0 }}>{status === "new" ? "No new reports." : "No handled reports yet."}</p></div>}
    </ModShell>
  );
}
