"use client";
import { useEffect, useMemo, useState } from "react";
import { quote } from "@/lib/pricing.ts";
import { chosenExtras, extraLimit, extrasParam, unitsNeeded, type BookingOptions } from "@/lib/booking-options.ts";
import { refundLine, bookedWithin14Days, type Policy } from "@/lib/policy.ts";
import { money, shortDate, longDate } from "@/lib/format";
import { about, type Guide } from "@/lib/currency.ts";

interface Props {
  slug: string; balanceRule: "30_days_before" | "on_arrival"; policy: Policy; bookable: boolean; sample: boolean;
  options: { id: string; name: string; supplement: number; sleeps: number; kind: string; bed: string | null }[];
  request?: boolean;
  dates: { id: string; start: string; left: number; price: number; deposit: number; full?: number; earlyUntil?: string | null }[];
  extras?: BookingOptions["extras"]; night?: BookingOptions["night"];
  /** Rooms or beds left by date, for room types the host has set a number for. */
  rooms?: Record<string, Record<string, number>>;
  /** For the rough price in the guest's own currency. */
  guide?: Guide | null;
}

export function BookBox(p: Props) {
  const firstOpen = p.dates.find((d) => d.left > 0);
  const [dateId, setDate] = useState(firstOpen?.id ?? "");
  const [optId, setOpt] = useState(p.options[0]?.id ?? "");
  const [guests, setGuests] = useState(1);
  const [month, setMonth] = useState(firstOpen?.start.slice(0, 7) ?? p.dates[0]?.start.slice(0, 7) ?? "");
  const [added, setAdded] = useState<Record<string, number>>({});
  const [nights, setNights] = useState(0);
  // Long calendars are shown a month at a time.
  const months = p.dates.length > 8 ? [...new Set(p.dates.map((d) => d.start.slice(0, 7)))] : [];
  const shown = months.length ? p.dates.filter((d) => d.start.startsWith(month)) : p.dates;
  const date = p.dates.find((d) => d.id === dateId);
  const opt = p.options.find((o) => o.id === optId);
  const maxGuests = Math.min(8, date?.left ?? 1);
  // Rooms that suit the group: shared rooms always work; private rooms need to sleep everyone.
  const roomLeft = (o: Props["options"][number]) => p.rooms?.[dateId]?.[o.id];
  const sleepsAll = (o: Props["options"][number]) => o.kind === "shared" || o.kind === "dorm" || o.sleeps >= guests;
  const hasRoom = (o: Props["options"][number]) => (roomLeft(o) ?? Infinity) >= unitsNeeded(o, guests);
  const fits = (o: Props["options"][number]) => sleepsAll(o) && hasRoom(o);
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
  const picked = useMemo(() => chosenExtras(extrasParam(added), { extras: p.extras }, guests), [added, p.extras, guests]);
  const q = useMemo(() => (date ? quote({ pricePp: date.price, depositPp: date.deposit, supplementPp: opt?.supplement ?? 0, guests, startDate: date.start, balanceRule: p.balanceRule, extras: picked, nights, nightPp: p.night?.price_pence }) : null), [date, opt, guests, p.balanceRule, picked, nights, p.night]);
  const roomGone = !!opt && !hasRoom(opt);
  const from = p.dates.length ? Math.min(...p.dates.map((d) => d.price)) : 0;
  const href = date ? `/book/${p.slug}?date=${date.id}&room=${optId}&guests=${guests}${picked.length ? `&extras=${extrasParam(Object.fromEntries(picked.map((x) => [x.id, x.qty])))}` : ""}${nights ? `&nights=${nights}` : ""}` : "#";

  return (
    <div className="book-card">
      {p.dates.length > 0 && <div className="book-price"><div><span>from</span> <strong>{money(from)}</strong> <span>/ person</span>{about(from, p.guide) && <span className="about-price">{about(from, p.guide)}</span>}</div></div>}
      {!p.dates.length ? <p className="muted">No dates are open right now. Follow the host to hear about new dates.</p> : (
        <>
          <span className="book-label">Choose a start date</span>
          {months.length > 0 && <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ marginBottom: 8 }}>
            {months.map((m) => <option key={m} value={m}>{new Date(m + "-15T12:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</option>)}
          </select>}
          <div className="dates">
            {shown.map((d) => (
              <button key={d.id} type="button" className="date-opt" aria-pressed={d.id === dateId} disabled={d.left <= 0} onClick={() => { setDate(d.id); setGuests(1); }}>
                <b>{shortDate(d.start)}</b>
                <small className={d.left > 0 && d.left <= 3 ? "low" : undefined}>{d.left <= 0 ? "Fully booked" : `${money(d.price)} · ${d.left} place${d.left === 1 ? "" : "s"}`}</small>
              </button>
            ))}
          </div>
          {date?.full && date.earlyUntil && <p className="small early-note">Early bird: {money(date.price)} each if you book by {longDate(date.earlyUntil)}, then {money(date.full)}.</p>}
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
              {p.options.map((o) => <option key={o.id} value={o.id} disabled={!fits(o)}>{o.name} · sleeps {o.sleeps}{o.supplement ? ` · +${money(o.supplement)} pp` : ""}{!sleepsAll(o) ? " (too small)" : !hasRoom(o) ? " (none left)" : (roomLeft(o) ?? 9) <= 3 ? ` (${roomLeft(o)} left)` : ""}</option>)}
            </select>
            {opt && guests > 1 && (opt.kind === "shared" || opt.kind === "dorm") && <span className="small muted">Shared room: you may share with other guests. Choose a private room to stay together.</span>}
            {opt && guests > 1 && opt.kind !== "shared" && opt.kind !== "dorm" && <span className="small" style={{ color: "var(--forest-2)" }}>✓ You’ll share this room together.</span>}
          </>}
          {p.night && (
            <div className="add-row">
              <div><b>Extra nights</b><small>{money(p.night.price_pence)} per person, per night. Added after the retreat ends.</small></div>
              <Stepper label="extra nights" n={nights} max={p.night.max} set={setNights} />
            </div>
          )}
          {!!p.extras?.length && (
            <details className="add-extras" open={p.extras.length <= 3}>
              <summary>Add extras{picked.length ? ` (${picked.reduce((s, x) => s + x.qty, 0)} added)` : ""}</summary>
              {p.extras.map((x) => (
                <div key={x.id} className="add-row">
                  <div><b>{x.name}</b><small>{money(x.price_pence)} {x.per === "person" ? "per person" : "per booking"}{x.about ? `. ${x.about}` : ""}</small></div>
                  <Stepper label={x.name} n={Math.min(added[x.id] ?? 0, extraLimit(x, guests))} max={extraLimit(x, guests)} set={(n) => setAdded({ ...added, [x.id]: n })} />
                </div>
              ))}
            </details>
          )}
          {q && date && (
            <div className="breakdown" aria-live="polite">
              <div><span>{money(date.price + (opt?.supplement ?? 0))} × {guests} guest{guests > 1 ? "s" : ""}</span><span>{money(q.stay)}</span></div>
              {q.nights > 0 && <div><span>{nights} extra night{nights === 1 ? "" : "s"}</span><span>{money(q.nights)}</span></div>}
              {picked.map((x) => <div key={x.id}><span>{x.qty > 1 ? `${x.qty} × ` : ""}{x.name}</span><span>{money(x.qty * x.unit_pence)}</span></div>)}
              <div><span>Booking and card fees</span><span>{money(0)}</span></div>
              <div className="total"><span>Total</span><span>{money(q.total)}</span></div>
              {about(q.total, p.guide) && <div><span className="small">In your currency</span><span className="small">{about(q.total, p.guide)}</span></div>}
              <div className="today"><span>{q.payInFull ? "Pay today (in full)" : "Pay today (deposit)"}</span><span>{money(q.payNow)}</span></div>
              {q.balanceDueDate && <div><span>Balance due {longDate(q.balanceDueDate)}</span><span>{money(q.balance)}</span></div>}
              {q.balanceOnArrival && <div><span>Paid to the host on arrival</span><span>{money(q.balance)}</span></div>}
              <div><span className="small">{refundLine(p.policy, date.start)}</span></div>
              {bookedWithin14Days(date.start) && <div><span className="small" style={{ color: "#a3431f" }}><b>Booked within 14 days: this booking is non-refundable.</b></span></div>}
            </div>
          )}
          {!date ? <p className="notice">Every date is fully booked. Ask the host about new dates below.</p> : p.bookable
            ? roomGone || (opt && !sleepsAll(opt)) ? <p className="notice warn">{roomGone ? "That room is full on this date." : "That room is too small for your group."} Please choose another room.</p> : (p.request ? <a className="btn btn-primary" href="#ask">Request to book</a> : <a className="btn btn-primary" href={href}>Book instantly, pay {q ? money(q.payNow) : ""} today</a>)
            : <p className="notice warn">{p.sample ? "This is an example listing for the preview. It can’t be booked." : "This retreat isn’t taking bookings yet."}</p>}
        </>
      )}
      <a className="btn btn-ghost" href="#ask" style={{ color: "var(--forest)" }}>Ask the host a question</a>
      <div className="book-assure">
        <div>✓ No booking or card fees for guests</div>
        <div>✓ Your money is held by Stripe until the retreat starts (85 days at most)</div>
        <div>✓ 72-hour cooling-off when you book 14+ days ahead</div>
      </div>
    </div>
  );
}

function Stepper({ label, n, max, set }: { label: string; n: number; max: number; set: (n: number) => void }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Fewer: ${label}`} disabled={n <= 0} onClick={() => set(n - 1)}>−</button>
      <output aria-label={label}>{n}</output>
      <button type="button" aria-label={`More: ${label}`} disabled={n >= max} onClick={() => set(n + 1)}>+</button>
    </div>
  );
}
