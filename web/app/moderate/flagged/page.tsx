import { ModShell } from "@/components/ModShell";
import { RuleGroups } from "@/components/ModRules";
import { requireArea, staffAreas, isAdmin } from "@/lib/auth";
import { opens } from "@/lib/staff.ts";
import { flaggedMessages } from "@/lib/flagged-data";
import { decideMessage } from "@/app/actions/flagged";

export const metadata = { title: "Flagged messages | FindYogaRetreats", robots: { index: false } };
const KIND: Record<string, string> = { email: "email", url: "link", phone: "phone number", social: "social account", bypass: "booking outside the site", promo: "discount code" };
const PAGE = 30;

export default async function ModFlagged({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("messages");
  const sp = await searchParams, all = await flaggedMessages(), seesHosts = opens("/moderate/hosts", staffAreas(v), isAdmin(v));
  return (
    <ModShell viewer={v} current="/moderate/flagged">
      <div className="dash-top"><h1>Flagged messages</h1></div>
      <p className="muted">Messages that look like they share contact details before a booking, or suggest booking outside the site. Stopped messages haven’t been delivered.</p>
      {sp.done && <p className="notice" role="status">{sp.done === "sent" ? "Delivered. We’ve emailed the person it was for." : "Checked. Thank you."}</p>}
      {sp.error && <p className="notice error" role="alert">{sp.error === "save" ? "That didn’t save. Please try again." : sp.error === "own" ? "That message is from your own conversation, so someone else on the team has to decide." : "Someone has already checked that message."}</p>}
      <div className="panel"><RuleGroups groups={["messages"]} folded /></div>
      {all.length ? all.slice(0, PAGE).map((m) => {
        const byGuest = m.sender_id === m.thread.guest_id, host = m.thread.host;
        return (
          <div key={m.id} className="panel stack mt-2">
            <div className="row between"><b>{byGuest ? "From a guest to" : "From"} {seesHosts ? <a href={`/moderate/hosts/${host.id}`} style={{ textDecoration: "underline" }}>{host.name}</a> : host.name}{byGuest ? "" : " to a guest"}</b><span className={`badge${m.blocked_content ? " amber" : ""}`}>{m.blocked_content ? "Stopped" : "Delivered"}</span></div>
            <p style={{ whiteSpace: "pre-line", margin: 0, overflowWrap: "anywhere" }}>{m.body}</p>
            <p className="small muted" style={{ margin: 0, overflowWrap: "anywhere" }}>Found: {m.scan_result.map((f) => `${KIND[f.kind] ?? f.kind} “${f.match}”`).join(", ")}. {new Date(m.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
            <form action={decideMessage} className="row"><input type="hidden" name="id" value={m.id} />
              {m.blocked_content ? <><button className="btn btn-dark btn-sm" name="decision" value="keep">Keep it back</button><button className="btn btn-outline btn-sm" name="decision" value="deliver">It’s fine, deliver it</button></> : <button className="btn btn-dark btn-sm" name="decision" value="keep">I’ve checked this</button>}
              <a className="btn btn-outline btn-sm" href={`/messages/${m.thread_id}`}>Read the conversation</a></form>
          </div>
        );
      }) : <div className="panel mt-2"><p className="muted" style={{ margin: 0 }}>Nothing waiting. Flagged messages will show here.</p></div>}
      {all.length > PAGE && <p className="muted mt-2">{all.length - PAGE} more after these.</p>}
    </ModShell>
  );
}
