import { getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { loadBoard } from "@/lib/board";

/** GET ?date=<id>: the board as JSON (the page polls this so guest edits show up live). */
export async function GET(req: Request) {
  const v = await getViewer();
  if (!v?.host) return new Response("Unauthorized", { status: 401 });
  const board = await loadBoard(v.host.id, new URL(req.url).searchParams.get("date") ?? "");
  return board ? Response.json(board) : new Response("Not found", { status: 404 });
}

/** POST { bookingId, roomId?, notes? }: room allocation (drag and drop) and private host notes. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v?.host) return new Response("Unauthorized", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const db = admin();
  const { data: b } = await db.from("bookings").select("id, host_id").eq("id", String(body.bookingId ?? "")).maybeSingle();
  if (!b || b.host_id !== v.host.id) return new Response("Not found", { status: 404 });
  const patch: Record<string, unknown> = { booking_id: b.id, updated_at: new Date().toISOString() };
  if ("roomId" in body) {
    if (body.roomId) {
      const { data: room } = await db.from("rooms").select("id, venue:venues!inner(host_id)").eq("id", body.roomId).maybeSingle();
      if (!room || (room.venue as unknown as { host_id: string }).host_id !== v.host.id) return new Response("Bad room", { status: 400 });
    }
    patch.room_id = body.roomId || null;
  }
  if ("notes" in body) patch.host_notes = String(body.notes ?? "").slice(0, 2000) || null;
  await db.from("booking_guest_info").upsert(patch, { onConflict: "booking_id" });
  return Response.json({ ok: true });
}
