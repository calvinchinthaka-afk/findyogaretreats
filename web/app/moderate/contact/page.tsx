import { REPORT_TOPIC } from "@/lib/report.ts";
import { ModShell } from "@/components/ModShell";
import { StatusBadge } from "@/components/StatusBadge";
import { requireArea } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { markContact } from "@/app/actions/moderate";

export const metadata = { title: "Contact messages | FindYogaRetreats", robots: { index: false } };

export default async function ContactInbox({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireArea("messages");
  const sp = await searchParams;
  const status = sp.status === "handled" ? "handled" : "new";
  const { data } = await admin().from("contact_messages").select("*").eq("status", status).neq("topic", REPORT_TOPIC).order("created_at", { ascending: false }).limit(200);
  return (
    <ModShell viewer={v} current="/moderate/contact">
      <div className="dash-top"><h1>Contact messages</h1><div className="chips"><a className={`chip${status === "new" ? " on" : ""}`} href="/moderate/contact">New</a><a className={`chip${status === "handled" ? " on" : ""}`} href="/moderate/contact?status=handled">Handled</a></div></div>
      {(data ?? []).length ? (data ?? []).map((m) => (
        <div key={m.id} className="panel stack" style={{ marginBottom: 14 }}>
          <div className="row between"><div><b>{m.name}</b> · <a href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to FindYogaRetreats")}`}>{m.email}</a> <span className="badge">{m.topic}</span></div><span className="small muted">{new Date(m.created_at).toLocaleString("en-GB")}</span></div>
          <p style={{ whiteSpace: "pre-line", margin: 0 }}>{m.message}</p>
          <form action={markContact} className="row"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="status" value={status === "new" ? "handled" : "new"} /><StatusBadge status={m.status} /><button className="btn btn-outline btn-sm" type="submit">{status === "new" ? "Mark handled" : "Mark as new"}</button></form>
        </div>
      )) : <div className="empty"><h2>Inbox zero</h2><p>No {status} messages.</p></div>}
    </ModShell>
  );
}
