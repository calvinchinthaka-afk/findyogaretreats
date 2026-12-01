import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { requireViewer, getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Settings | FindYogaRetreats", robots: { index: false } };

async function save(formData: FormData) {
  "use server";
  const v = await getViewer();
  if (!v) redirect("/signin");
  await admin().from("profiles").update({
    full_name: String(formData.get("full_name") || "").slice(0, 120) || null,
    phone: String(formData.get("phone") || "").slice(0, 40) || null,
  }).eq("id", v.id);
  redirect("/account/settings?saved=1");
}

export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireViewer("/account/settings");
  const sp = await searchParams;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/account/settings" area="account" />
        <main>
          <div className="pane-head"><h1>Settings</h1></div>
          {sp.saved && <p className="notice">Saved.</p>}
          <form action={save} className="panel stack" style={{ maxWidth: 620 }}>
            <div className="fld"><label htmlFor="nm">Full name</label><input id="nm" name="full_name" defaultValue={v.profile.full_name ?? ""} /></div>
            <div className="fld"><label htmlFor="em">Email</label><input id="em" value={v.email} disabled /></div>
            <div className="fld"><label htmlFor="ph">Mobile</label><input id="ph" name="phone" type="tel" defaultValue={v.profile.phone ?? ""} /></div>
            <div className="row"><button className="btn btn-dark" type="submit">Save</button><a className="btn btn-outline" href="/reset-password">Change password</a></div>
          </form>
        </main>
      </div>
    </Shell>
  );
}
