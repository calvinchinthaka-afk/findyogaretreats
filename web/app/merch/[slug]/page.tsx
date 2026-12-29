import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { MerchPreview } from "@/components/MerchPreview";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";
import { orderMerch } from "@/app/actions/merch";
import { PRODUCTS, type MerchDesign } from "@/lib/merch";
import { money } from "@/lib/format";

export const metadata = { title: "Retreat merchandise | FindYogaRetreats", robots: { index: false } };

export default async function MerchShop({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const sp = await searchParams;
  if (!isConfigured.supabase()) notFound();
  const db = admin();
  const { data: h } = await db.from("hosts").select("id, name, slug").eq("slug", slug).maybeSingle();
  if (!h) notFound();
  const { data } = await db.from("merch_designs").select("*").eq("host_id", h.id).eq("status", "live");
  const items = (data ?? []) as { id: string; product: string; design: MerchDesign; price_pence: number }[];
  return (
    <Shell>
      <main className="wrap app-page">
        <a className="link-arrow small" href={`/hosts/${h.slug}`}>← {h.name}</a>
        <h1 className="mt-1">{h.name} merch</h1>
        {sp.ordered && <p className="notice">Thanks! Your order is saved. We’ll email you to pay and confirm delivery as soon as printing opens.</p>}
        {items.length ? <><h2 className="visually-hidden">Products</h2><div className="cards">{items.map((m) => (
          <form key={m.id} action={orderMerch} className="card">
            <input type="hidden" name="design_id" value={m.id} /><input type="hidden" name="slug" value={h.slug} />
            <div className="card-media merch-media"><MerchPreview product={m.product} d={m.design} /></div>
            <div className="card-body stack">
              <h3>{PRODUCTS[m.product]?.label}</h3><b>{money(m.price_pence)}</b>
              <div className="row">
                {PRODUCTS[m.product]?.sizes.length ? <select name="size" className="input" aria-label="Size">{PRODUCTS[m.product].sizes.map((s) => <option key={s}>{s}</option>)}</select> : null}
                <input className="input" name="quantity" aria-label="How many" type="number" min={1} max={50} defaultValue={1} style={{ width: 70 }} />
                <button className="btn btn-dark btn-sm">Order</button>
              </div>
            </div>
          </form>
        ))}</div></> : <p className="muted">No merch yet.</p>}
      </main>
    </Shell>
  );
}
