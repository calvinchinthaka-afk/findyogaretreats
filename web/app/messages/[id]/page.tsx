import { redirect } from "next/navigation";
import { ReportLink } from "@/components/ReportLink";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { requireViewer, staffCan } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { reply } from "@/app/actions/messages";
import type { Host } from "@/lib/types";

export const metadata = { title: "Conversation | FindYogaRetreats", robots: { index: false } };

export default async function Thread({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await requireViewer(`/messages/${id}`);
  const db = admin();
  const { data: t } = await db.from("threads").select("*, host:hosts(*), guest:profiles(first_name, email), retreat:retreats(slug, title)").eq("id", id).maybeSingle();
  if (!t) redirect("/messages");
  const host = t.host as Host;
  const isGuest = t.guest_id === v.id, isHost = host.user_id === v.id;
  if (!isGuest && !isHost && !staffCan(v, "messages")) redirect("/messages");
  const { data: msgs } = await db.from("messages").select("*").eq("thread_id", id).order("created_at");
  if (isGuest || isHost) await db.from("messages").update({ read_at: new Date().toISOString() }).eq("thread_id", id).neq("sender_id", v.id).is("read_at", null);
  const guest = t.guest as { first_name: string | null; email: string };
  const other = isGuest ? host.name : guest.first_name || "Guest";
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/messages" area={isHost ? "host" : "account"} />
        <main>
          <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}>{t.subject}</p><h1>{other}</h1></div>{t.retreat && <a className="btn btn-outline btn-sm" href={`/retreats/${(t.retreat as { slug: string }).slug}`}>View retreat</a>}</div>
          {sp.sent && <p className="notice">Message sent. We’ll email you when {other} replies.</p>}
          {sp.error && <p className="notice error">{sp.error === "busy" ? "You’ve sent a lot of messages in the last hour. Please wait a little, then send this one." : sp.error === "example" ? "This is an example conversation, so messages can’t be sent in it." : "Please write a message."}</p>}
          {sp.blocked && <p className="notice error"><b>Message not sent.</b> To keep everyone safe, phone numbers, emails, links and social handles can only be shared after a booking is confirmed. Please keep the conversation here. A moderator will check it, in case we got it wrong.</p>}
          <div className="msgs-box">
            {(msgs ?? []).filter((m) => !m.blocked_content || m.sender_id === v.id || staffCan(v, "messages")).map((m) => (
              <div key={m.id} className={`msg ${m.sender_id === v.id ? "me" : "them"}${m.blocked_content ? " blocked" : ""}`}>
                {m.body}{m.blocked_content && <em className="small"> · Not delivered: contains contact details</em>}<small>{new Date(m.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
              </div>
            ))}
          </div>
          <form action={reply} className="stack mt-2">
            <input type="hidden" name="thread_id" value={id} />
            <div className="fld"><label htmlFor="message">Reply</label><textarea id="message" name="message" required maxLength={5000} /></div>
            <button className="btn btn-dark" type="submit">Send</button>
          </form>
          <p className="small muted mt-1">For your safety, keep payments and bookings on FindYogaRetreats. We never ask you to pay by bank transfer. Messages are checked automatically for contact details, and a moderator can read any that are flagged.</p>
          <ReportLink page={`/messages/${id}`} what="conversation" />
        </main>
      </div>
    </Shell>
  );
}
