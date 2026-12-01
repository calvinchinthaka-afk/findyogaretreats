import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { GuestBoard } from "@/components/GuestBoard";
import { requireHost } from "@/lib/auth";
import { loadBoard } from "@/lib/board";
import { dateRange } from "@/lib/format";

export const metadata = { title: "Guest board | FindYogaRetreats", robots: { index: false } };

export default async function DateBoard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await requireHost(`/host/dates/${id}`);
  const board = await loadBoard(v.host.id, id);
  if (!board) redirect("/host/bookings");
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={v} current="/host/bookings" area="host" />
        <main>
          <div className="pane-head"><div><p className="eyebrow" style={{ marginBottom: 4 }}>{dateRange(board.start, board.end)} · times in {board.timezone}</p><h1>{board.retreatTitle}</h1></div>
            <div className="row no-print"><a className="btn btn-dark btn-sm" href={`/host/dates/${id}/schedule`}>Schedule</a><a className="btn btn-outline btn-sm" href={`/host/retreats/${board.retreatId}#dates`}>Edit dates</a></div></div>
          <GuestBoard initial={board} />
        </main>
      </div>
    </Shell>
  );
}
