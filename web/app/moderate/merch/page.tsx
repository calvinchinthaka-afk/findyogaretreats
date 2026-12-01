import { ModShell } from "@/components/ModShell";
import { MerchPreview } from "@/components/MerchPreview";
import { requireModerator } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { reviewMerch } from "@/app/actions/moderate";
import { PRODUCTS, type MerchDesign } from "@/lib/merch";

export const metadata = { title: "Merch | FindYogaRetreats", robots: { index: false } };

export default async function ModMerch({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireModerator();
  const sp = await searchParams;
  const db = admin();
  const [{ data }, { data: orders }] = await Promise.all([
    db.from("merch_designs").select("id, product, design, host:hosts(name, slug)").eq("status", "approved"),
    db.from("merch_orders").select("id, size, quantity, status, created_at, design:merch_designs(product, host:hosts(name))").order("created_at", { ascending: false }).limit(50),
  ]);
  const list = (data ?? []) as unknown as { id: string; product: string; design: MerchDesign; host: { name: string; slug: string } }[];
  return (
    <ModShell viewer={v} current="/moderate/merch">
      <div className="dash-top"><h1>Merch</h1></div>
      {sp.done && <p className="notice">Done.</p>}
      <h2>Designs approved by hosts</h2>
      {list.length ? <div className="grid-3">{list.map((m) => (
        <form key={m.id} action={reviewMerch} className="panel stack"><input type="hidden" name="id" value={m.id} />
          <MerchPreview product={m.product} d={m.design} /><b>{m.host.name}</b><small>{PRODUCTS[m.product]?.label}</small>
          <div className="row"><button className="btn btn-dark btn-sm" name="decision" value="live">Put on sale</button><button className="btn btn-outline btn-sm" name="decision" value="draft">Send back</button></div>
        </form>))}</div> : <p className="muted">Nothing waiting.</p>}
      <h2 className="mt-3">Order requests</h2>
      <p className="small muted">These go to the print partner once it’s connected.</p>
      <ul className="timeline">{(orders ?? []).map((o) => { const d = o.design as unknown as { product: string; host: { name: string } }; return <li key={o.id}><span>{d.host.name} · {PRODUCTS[d.product]?.label} {o.size ?? ""} × {o.quantity}</span><span className="muted">{o.status} · {new Date(o.created_at).toLocaleDateString("en-GB")}</span></li>; })}</ul>
    </ModShell>
  );
}
