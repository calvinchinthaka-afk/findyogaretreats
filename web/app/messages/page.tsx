import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { unreadThreads } from "@/lib/nav-counts";

export const metadata = { title: "Messages | FindYogaRetreats", robots: { index: false } };

export default async function Messages() {
  const v = await requireViewer("/messages");
  const db = admin();
  const filters = [`guest_id.eq.${v.id}`, ...(v.host ? [`host_id.eq.${v.host.id}`] : [])];
  const [{ data }, unread] = await Promise.all([db.from("threads").select("id, subject, last_message_at, guest_id, host:hosts(name), guest:profiles(first_name, email)")
    .or(filters.join(",")).order("last_message_at", { ascending: false }).limit(100), unreadThreads(v)]);
  const threads = (data ?? []) as unknown as { id: string; subject: string; last_message_at: string; guest_id: string; host: { name: string }; guest: { first_name: string | null; email: string } }[];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/messages" area={v.host ? "host" : "account"} />
        <main>
          <div className="pane-head"><h1>Messages</h1></div>
          {threads.length ? (
            <div className="panel" style={{ padding: 0 }}>
              {threads.map((t) => {
                const other = t.guest_id === v.id ? t.host.name : t.guest.first_name || "Guest";
                return (
                  <a key={t.id} href={`/messages/${t.id}`} className={`thread${unread.has(t.id) ? " unread" : ""}`}>
                    <span className="av" style={{ background: "var(--forest-2)" }}>{other.charAt(0).toUpperCase()}</span>
                    <div><strong>{other}</strong><small>{t.subject} · {new Date(t.last_message_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</small></div>
                    {unread.has(t.id) && <span className="count">{unread.get(t.id)} new</span>}
                  </a>
                );
              })}
            </div>
          ) : <div className="empty"><div className="ico-circle"><Icon name="chat" /></div><h2>No messages yet</h2><p>Questions you send to hosts, and their replies, appear here.</p></div>}
        </main>
      </div>
    </Shell>
  );
}
