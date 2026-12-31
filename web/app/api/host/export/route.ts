import { getViewer } from "@/lib/auth";
import { hostDid } from "@/lib/record";
import { dateRange } from "@/lib/format";
import { loadBoard, type BoardGuest } from "@/lib/board";

/** Guest sheet as CSV (opens in Excel / Google Sheets). */
export async function GET(req: Request) {
  const v = await getViewer();
  if (!v?.host) return new Response("Unauthorized", { status: 401 });
  const b = await loadBoard(v.host.id, new URL(req.url).searchParams.get("date") ?? "");
  if (!b) return new Response("Not found", { status: 404 });
  const board = b;
  await hostDid({ ...v, host: v.host }, { entity: "schedule", id: b.dateId, action: "download", label: `${b.retreatTitle}, ${dateRange(b.start, b.end)}`, note: `${b.guests.length} booking${b.guests.length === 1 ? "" : "s"}` });
  const room = (id: string | null) => board.rooms.find((r) => r.id === id)?.name ?? "";
  const cols: [string, (g: BoardGuest) => unknown][] = [
    ["Name", (g) => g.name], ["Country", (g) => g.country], ["Guests", (g) => g.guests], ["Room choice", (g) => g.roomChoice], ["Added", (g) => g.extras.join(", ")], ["Room", (g) => room(g.roomId)],
    ["Payment", (g) => g.payment], ["Paid £", (g) => (g.paid / 100).toFixed(2)], ["Total £", (g) => (g.total / 100).toFixed(2)],
    ["Arrival", (g) => g.arrival], ["Departure", (g) => g.departure], ["Flight", (g) => g.flight], ["Pickup", (g) => (g.pickup === null ? "" : g.pickup ? "yes" : "no")],
    ["Diet", (g) => g.dietary], ["Allergies", (g) => g.allergies], ["Health", (g) => g.health], ["Yoga level", (g) => g.yogaLevel],
    ["Emergency contact", (g) => g.emergency], ["Mobile", (g) => g.phone], ["Notes", (g) => g.notes],
  ];
  // Guests type some of this: a leading = + - @ would run as a formula in a spreadsheet (plain phone numbers are fine).
  const cell = (x: unknown) => { let s = String(x ?? ""); if (/^[=+\-@\t\r]/.test(s) && !/^\+[\d\s()-]+$/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [cols.map((c) => c[0]).join(","), ...b.guests.map((g) => cols.map((c) => cell(c[1](g))).join(","))].join("\n");
  return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="guests-${b.start}.csv"`, "Cache-Control": "no-store" } });
}
