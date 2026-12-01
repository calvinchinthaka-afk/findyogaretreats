import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { RetreatEditor } from "@/components/RetreatEditor";
import { requireHost } from "@/lib/auth";

export const metadata = { title: "New retreat | FindYogaRetreats", robots: { index: false } };

export default async function NewRetreat({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireHost("/host/retreats/new");
  const sp = await searchParams;
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/retreats" area="host" />
        <main>
          <div className="pane-head"><h1>New retreat</h1></div>
          {sp.error && <p className="notice error">{sp.error === "save" ? "Couldn’t save. Please try again." : sp.error}</p>}
          <RetreatEditor userId={v.id} />
        </main>
      </div>
    </Shell>
  );
}
