import { photo, THUMB } from "@/lib/photo.ts";
import { notFound } from "next/navigation";
import { ReportLink } from "@/components/ReportLink";
import { Shell } from "@/components/Shell";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { getViewer } from "@/lib/auth";
import type { Profile } from "@/lib/types";

export const metadata = { title: "Guest profile | FindYogaRetreats", robots: { index: false } };

/** Guest profiles are private by default: visible to the guest, hosts of their booked retreats,
 *  and the public only for the fields the guest chose to share. First name only, never contact details. */
export default async function GuestProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (!isConfigured.supabase()) notFound();
  const db = admin();
  const { data: p } = await db.from("profiles").select("*").eq("id", id).maybeSingle<Profile>();
  if (!p) notFound();
  const v = await getViewer();
  const self = v?.id === id;
  const host = v?.host ? !!(await db.from("bookings").select("id").eq("guest_id", id).eq("host_id", v.host.id).in("status", ["confirmed", "completed"]).limit(1).maybeSingle()).data : false;
  const pub = p.visibility ?? {};
  const show = (k: string) => self || host || pub[k] === true;
  if (!self && !host && !pub.profile) notFound();
  const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("guest_id", id).eq("status", "completed");
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 720 }}>
        <div className="ig-head">
          {p.photo_url && show("photo") ? <img className="ig-avatar" {...photo(p.photo_url, THUMB, "1:1")} alt="" /> : <span className="ig-avatar">{(p.first_name ?? "G").charAt(0)}</span>}
          <div className="ig-info">
            <h1 style={{ margin: 0 }}>{p.first_name ?? "Guest"}</h1>
            <div className="ig-stats"><span><b>{count ?? 0}</b> retreats completed</span>{(count ?? 0) > 0 && <span className="badge green">Verified guest</span>}</div>
            {show("bio") && p.bio && <p>{p.bio}</p>}
          </div>
        </div>
        <div className="panel stack">
          {show("yoga_level") && p.yoga_level && <p><b>Yoga level:</b> {p.yoga_level}</p>}
          {show("favourite_styles") && p.favourite_styles.length > 0 && <p><b>Favourite styles:</b> {p.favourite_styles.join(", ")}</p>}
          {show("why_yoga") && p.why_yoga && <p><b>Why I practise:</b> {p.why_yoga}</p>}
          {show("retreat_goals") && p.retreat_goals && <p><b>What I want from a retreat:</b> {p.retreat_goals}</p>}
        </div>
        {self && <p className="small muted mt-1">This is how your profile looks. <a href="/account/profile">Choose what’s public</a>.</p>}
        {!self && <ReportLink page={`/guests/${id}`} what="profile" />}
      </main>
    </Shell>
  );
}
