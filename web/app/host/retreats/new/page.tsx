import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { RetreatEditor } from "@/components/RetreatEditor";
import { requireHost } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import type { Venue } from "@/lib/types";

export const metadata = { title: "New retreat | FindYogaRetreats", robots: { index: false } };

export default async function NewRetreat({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/retreats/new");
  const sp = await searchParams;
  const { data: venues } = await admin().from("venues").select("*").eq("host_id", v.host.id);
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="pane-head"><h1>New retreat</h1></div>
          {sp.error && <p className="notice error">{sp.error}</p>}
          <p className="muted">Start with the listing. After saving you can add room choices, dates and prices.</p>
          <RetreatEditor userId={v.id} venues={(venues ?? []) as Venue[]} />
        </main>
      </div>
    </Shell>
  );
}
