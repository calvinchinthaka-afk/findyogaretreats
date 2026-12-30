import { RetreatWizard, type WizardProps } from "./RetreatWizard";
import { archiveRetreat } from "@/app/actions/host";
import { TYPE_LABEL, type RetreatWithParts } from "@/lib/retreats";
import { contentOf } from "@/lib/retreat-content.ts";
import { admin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { teachersForRetreat } from "@/lib/team-teachers";
import type { RetreatDetails, TeamMember } from "@/lib/retreat-details";
import type { RetreatContent, RoomOption, Venue } from "@/lib/types";

/** Gathers what the step-by-step form needs, including things to use again from the host's other retreats. */
export async function RetreatEditor({ r, content, versionStatus, userId, venues, booked }: {
  r: RetreatWithParts; content?: RetreatContent; versionStatus: string | null; userId: string; venues: Venue[]; booked: Record<string, number>;
}) {
  const [{ data }, teachers] = await Promise.all([
    admin().from("retreats").select("id, images, details, room_options:retreat_room_options(*)").eq("host_id", r.host_id).neq("id", r.id).order("updated_at", { ascending: false }).limit(20),
    teachersForRetreat(r.id, r.host_id),
  ]);
  const others = (data ?? []) as unknown as { images: string[] | null; details: RetreatDetails | null; room_options: RoomOption[] }[];
  const once = <T,>(list: T[], key: (x: T) => string) => [...new Map(list.map((x) => [key(x).trim().toLowerCase(), x])).values()];
  const savedTeam: TeamMember[] = once(others.flatMap((o) => o.details?.team ?? []), (t) => t.name).slice(0, 20);
  const savedRooms: WizardProps["savedRooms"] = once(others.flatMap((o) => o.room_options.filter((x) => x.active)), (x) => x.name).slice(0, 12).map((o) => ({
    id: "", name: o.name, supplement: String(o.supplement_pence / 100), desc: o.description ?? "", kind: o.kind ?? "shared", bed: o.bed ?? "", sleeps: String(o.sleeps ?? 1), size: o.size_m2 ? String(o.size_m2) : "", features: (o.features ?? []).join("|"), photos: (o.photos ?? []).join("|"), quantity: o.quantity ? String(o.quantity) : "" }));
  const gallery = [...new Set(others.flatMap((o) => [...(o.images ?? []), ...(o.details?.food_photos ?? [])]))].slice(0, 80);
  return (<>
    <RetreatWizard r={{ ...r, host: { id: r.host.id, name: r.host.name, slug: r.host.slug } as typeof r.host }} content={{ ...contentOf(r as unknown as RetreatContent), ...content }} versionStatus={versionStatus} userId={userId} venues={venues} booked={booked} typeLabels={TYPE_LABEL}
      minDep={Math.round((env.rates.commission + 0.03) * 100)} gallery={gallery} savedTeam={savedTeam} savedRooms={savedRooms} teachers={teachers} />
    {r.status !== "archived" && <form action={archiveRetreat} className="mt-2"><input type="hidden" name="id" value={r.id} /><button className="link-btn small" type="submit">Archive this retreat (hide it from guests)</button></form>}
  </>);
}
