import { Shell } from "@/components/Shell";
import { RetreatCard } from "@/components/RetreatCard";
import { Icon } from "@/components/Icon";
import { requireViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { searchRetreats } from "@/lib/retreats";

export const metadata = { title: "Wishlist | FindYogaRetreats", robots: { index: false } };

export default async function Wishlist() {
  const v = await requireViewer("/wishlist");
  const { data } = await admin().from("wishlist_items").select("retreat_id").eq("user_id", v.id);
  const ids = (data ?? []).map((x) => x.retreat_id as string);
  const list = ids.length ? await searchRetreats({ ids }) : [];
  return (
    <Shell>
      <main className="wrap app-page">
        <div className="pane-head"><h1>Your wishlist</h1>{list.length > 1 && <a className="btn btn-outline btn-sm" href={`/compare?ids=${list.slice(0, 3).map((r) => r.id).join(",")}`}><Icon name="compare" /> Compare</a>}</div>
        {list.length ? <><h2 className="visually-hidden">Saved retreats</h2><div className="cards">{list.map((r) => <RetreatCard key={r.id} r={r} saved />)}</div></>
          : <div className="empty"><div className="ico-circle"><Icon name="heart" /></div><h2>Nothing saved yet</h2><p>Tap the heart on any retreat to keep it here.</p><a className="btn btn-dark" href="/search">Find a retreat</a></div>}
      </main>
    </Shell>
  );
}
