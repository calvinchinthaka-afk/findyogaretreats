"use client";
import { useMemo, useState } from "react";
import { priceFor } from "@/lib/pricing";
import { money, shortDate, longDate } from "@/lib/format";
import { refundLine } from "@/lib/policy";
import type { Policy } from "@/lib/types";

interface Props {
  slug: string; currency: string; depositPercent: number; balanceDueDays: number; mode: "instant" | "request";
  policy: Policy; freeDays: number; bookable: boolean;
  rooms: { id: string; name: string; price: number }[];
  dates: { id: string; start: string; left: number }[];
}

export function BookBox(p: Props) {
  const firstOpen = p.dates.find((d) => d.left > 0);
  const [dateId, setDate] = useState(firstOpen?.id ?? "");
  const [roomId, setRoom] = useState(p.rooms[0]?.id ?? "");
  const [guests, setGuests] = useState(1);
  const date = p.dates.find((d) => d.id === dateId);
  const room = p.rooms.find((r) => r.id === roomId);
  const maxGuests = Math.min(8, date?.left ?? 1);
  const calc = useMemo(() => (date && room ? priceFor({ deposit_percent: p.depositPercent, balance_due_days: p.balanceDueDays }, room.price, date.start, guests) : null), [date, room, guests, p.depositPercent, p.balanceDueDays]);
  const from = p.rooms.length ? Math.min(...p.rooms.map((r) => r.price)) : 0;
  const href = date && room ? `/book/${p.slug}?date=${date.id}&room=${room.id}&guests=${guests}` : "#";
  const verb = p.mode === "request" ? "Request to book" : "Book now";

  return (
    <div className="book-card">
      <div className="book-price"><div><span>from</span> <strong>{money(from, p.currency)}</strong> <span>/ person</span></div></div>
      {!p.dates.length ? <p className="muted">No dates are open right now. Ask the host about the next one.</p> : (
        <>
          <span className="book-label">Choose a start date</span>
          <div className="dates">
            {p.dates.map((d) => (
              <button key={d.id} type="button" className="date-opt" aria-pressed={d.id === dateId} disabled={d.left <= 0} onClick={() => { setDate(d.id); setGuests(1); }}>
                <b>{shortDate(d.start)}</b>
                <small className={d.left > 0 && d.left <= 3 ? "low" : undefined}>{d.left <= 0 ? "Fully booked" : `${d.left} place${d.left === 1 ? "" : "s"} left`}</small>
              </button>
            ))}
          </div>
          <label className="book-label" htmlFor="roomSelect">Room</label>
          <select id="roomSelect" value={roomId} onChange={(e) => setRoom(e.target.value)}>
            {p.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {money(r.price, p.currency)} pp</option>)}
          </select>
          <span className="book-label">Guests</span>
          <div className="guests">
            <span>{guests} guest{guests > 1 ? "s" : ""}</span>
            <div className="stepper">
              <button type="button" aria-label="Fewer guests" disabled={guests <= 1} onClick={() => setGuests(guests - 1)}>−</button>
              <output>{guests}</output>
              <button type="button" aria-label="More guests" disabled={guests >= maxGuests} onClick={() => setGuests(guests + 1)}>+</button>
            </div>
          </div>
          {calc && date && room && (
            <div className="breakdown" aria-live="polite">
              <div><span>{money(room.price, p.currency)} × {guests} guest{guests > 1 ? "s" : ""}</span><span>{money(calc.total, p.currency)}</span></div>
              <div><span>Booking fee</span><span>{money(0, p.currency)}</span></div>
              <div className="total"><span>Total</span><span>{money(calc.total, p.currency)}</span></div>
              <div className="today"><span>{calc.balance ? "Pay today (deposit)" : "Pay today"}</span><span>{money(calc.deposit, p.currency)}</span></div>
              {calc.balance > 0 && <div><span>Balance due {longDate(calc.balanceDueDate!)}</span><span>{money(calc.balance, p.currency)}</span></div>}
              <div><span className="small">{refundLine(p.policy, p.freeDays, date.start)}</span></div>
            </div>
          )}
          {p.bookable
            ? <a className="btn btn-primary" href={href} aria-disabled={!date}>{verb}, pay {calc ? money(calc.deposit, p.currency) : ""} {p.mode === "request" ? "if accepted" : "today"}</a>
            : <p className="notice warn">This retreat isn’t taking bookings yet.</p>}
        </>
      )}
      <a className="btn btn-ghost" href="#ask" style={{ color: "var(--forest)" }}>Ask the host a question</a>
      <div className="book-assure">
        <div>✓ No booking or card fees</div>
        <div>✓ Payment held by us until your retreat starts</div>
        <div>✓ {p.mode === "request" ? "Your card is only charged if the host accepts" : "Instant confirmation"}</div>
      </div>
    </div>
  );
}
