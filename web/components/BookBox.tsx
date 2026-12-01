"use client";
import { useEffect, useMemo, useState } from "react";
import { quote } from "@/lib/pricing.ts";
import { refundLine, bookedWithin14Days, type Policy } from "@/lib/policy.ts";
import { money, shortDate, longDate } from "@/lib/format";

interface Props {
  slug: string; balanceRule: "30_days_before" | "on_arrival"; policy: Policy; bookable: boolean; sample: boolean;
  options: { id: string; name: string; supplement: number; sleeps: number; kind: string; bed: string | null }[];
  request?: boolean;
  dates: { id: string; start: string; left: number; price: number; deposit: number }[];
}

export function BookBox(p: Props) {
  const firstOpen = p.dates.find((d) => d.left > 0);
  const [dateId, setDate] = useState(firstOpen?.id ?? "");
  const [optId, setOpt] = useState(p.options[0]?.id ?? "");
  const [guests, setGuests] = useState(1);
  const date = p.dates.find((d) => d.id === dateId);
  const opt = p.options.find((o) => o.id === optId);
  const maxGuests = Math.min(8, date?.left ?? 1);
  // Rooms that suit the group: shared rooms always work; private rooms need to sleep everyone.
  const fits = (o: Props["options"][number]) => o.kind === "shared" || o.kind === "dorm" || o.sleeps >= guests;
  const changeGuests = (n: number) => {
    setGuests(n);
    const cur = p.options.find((o) => o.id === optId);
    if (cur && !(cur.kind === "shared" || cur.kind === "dorm" || cur.sleeps >= n)) { const better = p.options.find((o) => o.kind !== "shared" && o.kind !== "dorm" && o.sleeps >= n); if (better) setOpt(better.id); }
  };
  useEffect(() => {
    // "Choose this room" buttons on the page pick the room here.
    const pick = (e: Event) => { const id = (e.target as HTMLElement).closest("[data-room]")?.getAttribute("data-room"); if (id) setOpt(id); };
    document.addEventListener("click", pick);
    return () => document.removeEventListener("click", pick);
  }, []);
  const q = useMemo(() => (date ? quote({ pricePp: date.price, depositPp: date.deposit, supplementPp: opt?.supplement ?? 0, guests, startDate: date.start, balanceRule: p.balanceRule }) : null), [date, opt, guests, p.balanceRule]);
  const from = p.dates.length ? Math.min(...p.dates.map((d) => d.price)) : 0;
  const href = date ? `/book/${p.slug}?date=${date.id}&room=${optId}&guests=${guests}` : "#";

  return (
    <div className="book-card">
      <div className="book-price"><div><span>from</span> <strong>{money(from)}</strong> <span>/ person</span></div></div>
      {!p.dates.length ? <p className="muted">No dates are open right now. Follow the host to hear about new dates.</p> : (
        <>
          <span className="book-label">Choose a start date</span>
          <div className="dates">
            {p.dates.map((d) => (
              <button key={d.id} type="button" className="date-opt" aria-pressed={d.id === dateId} disabled={d.left <= 0} onClick={() => { setDate(d.id); setGuests(1); }}>
                <b>{shortDate(d.start)}</b>
                <small className={d.left > 0 && d.left <= 3 ? "low" : undefined}>{d.left <= 0 ? "Fully booked" : `${money(d.price)} · ${d.left} place${d.left === 1 ? "" : "s"}`}</small>
              </button>
            ))}
          </div>
          <span className="book-label">Guests</span>
          <div className="guests">
            <span>{guests} guest{guests > 1 ? "s" : ""}{guests === 2 ? " (e.g. a couple or friends)" : ""}</span>
            <div className="stepper">
              <button type="button" aria-label="Fewer guests" disabled={guests <= 1} onClick={() => changeGuests(guests - 1)}>−</button>
              <output>{guests}</output>
              <button type="button" aria-label="More guests" disabled={guests >= maxGuests} onClick={() => changeGuests(guests + 1)}>+</button>
            </div>
          </div>
          {p.options.length > 0 && <>
            <label className="book-label" htmlFor="roomSelect">Room</label>
            <select id="roomSelect" value={optId} onChange={(e) => setOpt(e.target.value)}>
              {p.options.map((o) => <option key={o.id} value={o.id} disabled={!fits(o)}>{o.name} · sleeps {o.sleeps}{o.supplement ? ` · +${money(o.supplement)} pp` : ""}{!fits(o) ? " (too small)" : ""}</option>)}
            </select>
            {opt && guests > 1 && (opt.kind === "shared" || opt.kind === "dorm") && <span className="small muted">Shared room: you may share with other guests. Choose a private room to stay together.</span>}
            {opt && guests > 1 && opt.kind !== "shared" && opt.kind !== "dorm" && <span className="small" style={{ color: "var(--forest-2)" }}>✓ You’ll share this room together.</span>}
          </>}
          {q && date && (
            <div className="breakdown" aria-live="polite">
              <div><span>{money(date.price + (opt?.supplement ?? 0))} × {guests} guest{guests > 1 ? "s" : ""}</span><span>{money(q.total)}</span></div>
              <div><span>Booking and card fees</span><span>{money(0)}</span></div>
              <div className="total"><span>Total</span><span>{money(q.total)}</span></div>
              <div className="today"><span>{q.payInFull ? "Pay today (in full)" : "Pay today (deposit)"}</span><span>{money(q.payNow)}</span></div>
              {q.balanceDueDate && <div><span>Balance due {longDate(q.balanceDueDate)}</span><span>{money(q.balance)}</span></div>}
              {q.balanceOnArrival && <div><span>Paid to the host on arrival</span><span>{money(q.balance)}</span></div>}
              <div><span className="small">{refundLine(p.policy, date.start)}</span></div>
              {bookedWithin14Days(date.start) && <div><span className="small" style={{ color: "#a3431f" }}><b>Booked within 14 days: this booking is non-refundable.</b></span></div>}
            </div>
          )}
          {p.bookable
            ? (p.request ? <a className="btn btn-primary" href="#ask">Request to book</a> : <a className="btn btn-primary" href={href}>Book instantly, pay {q ? money(q.payNow) : ""} today</a>)
            : <p className="notice warn">{p.sample ? "This is an example listing for the preview. It can’t be booked." : "This retreat isn’t taking bookings yet."}</p>}
        </>
      )}
      <a className="btn btn-ghost" href="#ask" style={{ color: "var(--forest)" }}>Ask the host a question</a>
      <div className="book-assure">
        <div>✓ No booking or card fees for guests</div>
        <div>✓ Your money is held by Stripe until the retreat starts</div>
        <div>✓ 72-hour cooling-off when you book 14+ days ahead</div>
      </div>
    </div>
  );
}
