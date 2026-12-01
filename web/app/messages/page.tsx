import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Messages | FindYogaRetreats", robots: { index: false } };

export default async function Messages() {
  const v = await requireViewer("/messages");
  const db = admin();
  const filters = [`guest_id.eq.${v.id}`, ...(v.host ? [`host_id.eq.${v.host.id}`] : [])];
  const { data } = await db.from("threads").select("id, subject, last_message_at, guest_id, host:hosts(name), guest:profiles(full_name, email)")
    .or(filters.join(",")).order("last_message_at", { ascending: false }).limit(100);
  const threads = (data ?? []) as unknown as { id: string; subject: string; last_message_at: string; guest_id: string; host: { name: string }; guest: { full_name: string | null; email: string } }[];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/messages" area={v.host ? "host" : "account"} />
        <main>
          <div className="pane-head"><h1>Messages</h1></div>
          {threads.length ? (
            <div className="panel" style={{ padding: 0 }}>
              {threads.map((t) => {
                const other = t.guest_id === v.id ? t.host.name : t.guest.full_name || t.guest.email;
                return (
                  <a key={t.id} href={`/messages/${t.id}`} className="thread">
                    <span className="av" style={{ background: "var(--forest-2)" }}>{other.charAt(0).toUpperCase()}</span>
                    <div><strong>{other}</strong><small>{t.subject} · {new Date(t.last_message_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small></div>
                  </a>
                );
              })}
            </div>
          ) : <div className="empty"><div className="ico-circle"><Icon name="chat" /></div><h3>No messages yet</h3><p>Questions you send to hosts, and their replies, appear here.</p></div>}
        </main>
      </div>
    </Shell>
  );
}
