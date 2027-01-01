import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { StatusBadge } from "@/components/StatusBadge";
import { MerchPreview } from "@/components/MerchPreview";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { optInMerch, updateDesign } from "@/app/actions/merch";
import { PRODUCTS, type MerchDesign } from "@/lib/merch";
import { money } from "@/lib/format";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Merch | FindYogaRetreats", robots: { index: false } };

export default async function HostMerch({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/merch");
  const sp = await searchParams;
  const { data } = await admin().from("merch_designs").select("*").eq("host_id", v.host.id).order("created_at");
  const designs = (data ?? []) as { id: string; product: string; design: MerchDesign; status: string; price_pence: number }[];
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/merch" area="host" />
        <main>
          <div className="dash-top"><h1>Your merch line</h1>{designs.length > 0 && <a className="btn btn-outline btn-sm" href={`/merch/${v.host.slug}`}>View shop</a>}</div>
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          {sp.created && <p className="notice">Designs created from your profile. Edit the wording, then approve the ones you like.</p>}
          {sp.saved && <p className="notice">Saved.</p>}
          <p className="muted">Free to set up. Totes, T-shirts, hoodies and bottles with your retreat name, co-branded with a small FindYogaRetreats mark. Printed only when ordered, so no stock. Guests buy from your page, or you order welcome packs. Buyers pay the print cost plus a small margin.</p>
          {!designs.length ? (
            <form action={optInMerch} className="panel stack"><h2>Want your own merch?</h2><p className="muted" style={{ margin: 0 }}>We’ll design four products from your host name, retreat and location.</p><button className="btn btn-primary" style={{ justifySelf: "start" }}>Yes, I want this</button></form>
          ) : (
            <div className="grid-2">{designs.map((m) => (
              <form key={m.id} action={updateDesign} className="panel stack">
                <input type="hidden" name="id" value={m.id} />
                <MerchPreview product={m.product} d={m.design} />
                <div className="row between"><b>{PRODUCTS[m.product]?.label}</b><StatusBadge status={m.status === "approved" ? "in_review" : m.status} /></div>
                <span className="small muted">{money(m.price_pence)}</span>
                <div className="fld"><label>Main line</label><input name="line1" defaultValue={m.design.line1} maxLength={26} /></div>
                <div className="fld"><label>Small line</label><input name="line2" defaultValue={m.design.line2} maxLength={40} /></div>
                <div className="row"><button className="btn btn-outline btn-sm" name="intent" value="save">Save</button><button className="btn btn-dark btn-sm" name="intent" value="approve">Approve design</button></div>
              </form>
            ))}</div>
          )}
          {designs.length > 0 && <form action={optInMerch} className="mt-2"><button className="link-btn small">Start again with fresh designs</button></form>}
          <p className="small muted mt-2">No contact details, websites or social handles on merch. Orders are printed by our print-on-demand partner once it’s connected.</p>
        </main>
      </div>
    </Shell>
  );
}
