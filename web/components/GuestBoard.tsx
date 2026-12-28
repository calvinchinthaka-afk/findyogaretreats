"use client";
import { useEffect, useMemo, useState } from "react";
import type { Board, BoardGuest } from "@/lib/board";

const gbp = (p: number) => "£" + (p / 100).toLocaleString("en-GB", { maximumFractionDigits: 2 });
// Arrival times are venue-local wall-clock times: format them without converting time zones.
const when = (s: string | null) => (s ? new Date(s.slice(0, 16) + ":00Z").toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "—");
const TONE: Record<string, string> = { "paid in full": "green", "deposit paid": "", "balance due": "amber", "balance overdue": "red", "rest on arrival": "" };
type SortKey = "name" | "arrival" | "payment" | "room";

export function GuestBoard({ initial }: { initial: Board }) {
  const [b, setB] = useState(initial);
  const [view, setView] = useState<"table" | "rooms">("table");
  const [sort, setSort] = useState<SortKey>("arrival");
  const [filter, setFilter] = useState("");
  const [drag, setDrag] = useState<string | null>(null);

  // Guests' own edits (pre-arrival form) appear without reloading.
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await fetch(`/api/host/board?date=${b.dateId}`, { cache: "no-store" });
      if (r.ok) setB(await r.json());
    }, 20000);
    return () => clearInterval(t);
  }, [b.dateId]);

  async function save(bookingId: string, patch: { roomId?: string | null; notes?: string }) {
    setB((x) => ({ ...x, guests: x.guests.map((g) => (g.bookingId === bookingId ? { ...g, ...(patch.roomId !== undefined ? { roomId: patch.roomId } : {}), ...(patch.notes !== undefined ? { notes: patch.notes } : {}) } : g)) }));
    await fetch("/api/host/board", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bookingId, ...patch }) });
  }

  const roomName = (id: string | null) => b.rooms.find((r) => r.id === id)?.name ?? "";
  const rows = useMemo(() => {
    const q = filter.toLowerCase();
    const list = b.guests.filter((g) => !q || [g.name, g.country, g.dietary, g.allergies, g.payment, roomName(g.roomId)].join(" ").toLowerCase().includes(q));
    const key: Record<SortKey, (g: BoardGuest) => string> = { name: (g) => g.name, arrival: (g) => g.arrival ?? "9", payment: (g) => g.payment, room: (g) => roomName(g.roomId) || "~" };
    return [...list].sort((x, y) => key[sort](x).localeCompare(key[sort](y)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, sort, filter]);
  const used = (roomId: string) => b.guests.filter((g) => g.roomId === roomId).reduce((s, g) => s + g.guests, 0);
  const unplaced = b.guests.filter((g) => !g.roomId);
  const f = b.finance;

  return (
    <div className="board">
      <div className="stats board-fin">
        <div className="stat"><small>Total booked</small><b>{gbp(f.total)}</b><span className="flat">{b.guests.reduce((s, g) => s + g.guests, 0)} of {b.capacity} places</span></div>
        <div className="stat"><small>Deposits paid</small><b>{gbp(f.deposits)}</b><span className="flat">balances due {gbp(f.balancesDue)}{f.onArrival ? ` · on arrival ${gbp(f.onArrival)}` : ""}</span></div>
        <div className="stat"><small>Commission</small><b>{gbp(f.commission + f.cardFees)}</b><span className="flat">{f.cardFees ? `incl. ${gbp(f.cardFees)} international card top-up` : "UK cards"}</span></div>
        <div className="stat"><small>Expected payouts</small><b>{gbp(f.payouts)}</b><span className="flat">{gbp(f.released)} paid so far</span></div>
      </div>
      {!b.open && <p className="notice warn">This retreat ended more than 30 days ago, so guests’ personal details are no longer shown.</p>}
      <div className="row between no-print" style={{ margin: "14px 0" }}>
        <div className="chips">
          <button type="button" className={`chip${view === "table" ? " on" : ""}`} onClick={() => setView("table")}>Guest list</button>
          <button type="button" className={`chip${view === "rooms" ? " on" : ""}`} onClick={() => setView("rooms")}>Room plan</button>
        </div>
        <div className="row">
          <input className="input" placeholder="Filter (e.g. vegan, overdue)" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>Print</button>
          <a className="btn btn-outline btn-sm" href={`/api/host/export?date=${b.dateId}`}>Export CSV</a>
        </div>
      </div>

      {view === "table" ? (
        <div className="table-wrap panel" style={{ padding: 0 }}><table className="data-table board-table">
          <thead><tr>
            <th><button type="button" className="link-btn" onClick={() => setSort("name")}>Guest</button></th>
            <th><button type="button" className="link-btn" onClick={() => setSort("payment")}>Payment</button></th>
            <th><button type="button" className="link-btn" onClick={() => setSort("room")}>Room</button></th>
            <th>Food</th>
            <th><button type="button" className="link-btn" onClick={() => setSort("arrival")}>Arrival</button></th>
            <th>Flight · pickup</th><th>Private notes</th>
          </tr></thead>
          <tbody>{rows.map((g) => (
            <tr key={g.bookingId}>
              <td><b>{g.name}</b>{g.country ? ` · ${g.country}` : ""}<br /><span className="small muted">{g.guests > 1 ? `${g.guests} guests · ` : ""}{g.yogaLevel ?? ""}{g.age ? ` · ${g.age}` : ""}</span>
                {g.form !== "completed" && <><br /><span className="badge amber">Form not done</span></>}
                {(g.health || g.emergency) && <details className="small"><summary>More</summary>{g.health && <p><b>Health:</b> {g.health}</p>}{g.emergency && <p><b>Emergency:</b> {g.emergency}</p>}{g.phone && <p><b>Mobile:</b> {g.phone}</p>}</details>}</td>
              <td><span className={`badge ${TONE[g.payment]}`}>{g.payment}</span><br /><span className="small muted">{gbp(g.paid)} of {gbp(g.total)}</span></td>
              <td><select value={g.roomId ?? ""} onChange={(e) => save(g.bookingId, { roomId: e.target.value || null })} className="input">
                <option value="">{g.roomChoice ? `(${g.roomChoice})` : "Not placed"}</option>
                {b.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {used(r.id)}/{r.beds}</option>)}</select>{g.extras.length > 0 && <span className="small">Added: {g.extras.join(", ")}</span>}</td>
              <td>{g.dietary ?? "—"}{g.allergies && <><br /><b className="small" style={{ color: "#a3431f" }}>Allergy: {g.allergies}</b></>}</td>
              <td>{when(g.arrival)}<br /><span className="small muted">leaves {when(g.departure)}</span></td>
              <td>{g.flight ?? "—"}<br /><span className="small">{g.pickup === null ? "" : g.pickup ? "Pickup needed" : "No pickup"}</span></td>
              <td><textarea className="input" defaultValue={g.notes ?? ""} onBlur={(e) => e.target.value !== (g.notes ?? "") && save(g.bookingId, { notes: e.target.value })} rows={2} /></td>
            </tr>
          ))}</tbody>
        </table>{!rows.length && <p className="muted" style={{ padding: 20 }}>No guests yet.</p>}</div>
      ) : (
        <div className="room-plan">
          <h2 className="visually-hidden">Room plan</h2>
          {!b.rooms.length && <p className="notice warn">Add rooms to this retreat’s venue to plan beds. <a href="/host/venues">Venues & rooms</a></p>}
          <div className="room-col unplaced" onDragOver={(e) => e.preventDefault()} onDrop={() => drag && save(drag, { roomId: null })}>
            <h3>Not placed ({unplaced.reduce((s, g) => s + g.guests, 0)})</h3>
            {unplaced.map((g) => <span key={g.bookingId} className="guest-chip" draggable onDragStart={() => setDrag(g.bookingId)}>{g.name}{g.guests > 1 ? ` ×${g.guests}` : ""}</span>)}
          </div>
          {b.rooms.map((r) => {
            const inRoom = b.guests.filter((g) => g.roomId === r.id);
            const free = r.beds - used(r.id);
            return (
              <div key={r.id} className={`room-col${free < 0 ? " over" : ""}`} onDragOver={(e) => e.preventDefault()} onDrop={() => drag && save(drag, { roomId: r.id })}>
                <h3>{r.name} <small>{r.type} · {r.beds} bed{r.beds > 1 ? "s" : ""}</small></h3>
                {inRoom.map((g) => <span key={g.bookingId} className="guest-chip" draggable onDragStart={() => setDrag(g.bookingId)}>{g.name}{g.guests > 1 ? ` ×${g.guests}` : ""}</span>)}
                {Array.from({ length: Math.max(0, free) }, (_, i) => <span key={i} className="bed-empty">Empty bed</span>)}
                {free < 0 && <small style={{ color: "#a3431f" }}>Over by {-free}</small>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
