// What a host sells with a retreat and the booking rules: extras, transfers, extra nights, notice, moving dates
// and an open-all-year calendar. Pure functions, shared by the editor, the booking box and checkout.
import { addDays, daysBetween } from "./format.ts";
import { percentFor, type Policy } from "./policy.ts";

export type SoldExtra = { id: string; kind: "extra" | "transfer"; name: string; about?: string; price_pence: number; per: "person" | "booking"; max: number };
export type Season = { name?: string; from: string; to: string; price_pence: number };
export type OpenCalendar = {
  on: boolean; from: string; until?: string; weekdays: number[]; places: number; price_pence: number; deposit_pence: number;
  early_days?: number; early_off_pence?: number; seasons: Season[]; blocked: { from: string; to: string }[];
};
export type BookingOptions = { notice_days?: number; extras?: SoldExtra[]; night?: { price_pence: number; max: number }; moves?: boolean; open?: OpenCalendar };
/** An extra as agreed at checkout, copied onto the booking. */
export type BookedExtra = { id: string; name: string; kind: "extra" | "transfer"; per: "person" | "booking"; qty: number; unit_pence: number };

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** How far ahead an open-all-year calendar is on sale. */
export const OPEN_AHEAD_DAYS = 365;

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const all = (f: FormData, k: string) => f.getAll(k).map((x) => String(x).trim());
export const pence = (v: unknown) => { const n = Math.round(Number(v) * 100); return Number.isFinite(n) && String(v ?? "").trim() !== "" ? Math.min(Math.max(n, 0), 10_000_000) : 0; };
const int = (v: unknown, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && String(v ?? "").trim() !== "" ? Math.max(lo, Math.min(hi, n)) : undefined; };

type Read<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/** Extras, extra nights, notice and moving dates. The open calendar has its own form. */
export function rulesFromForm(f: FormData): Read<Omit<BookingOptions, "open">> {
  const ids = all(f, "sx_id"), names = all(f, "sx_name"), kinds = all(f, "sx_kind"), abouts = all(f, "sx_about"), prices = all(f, "sx_price"), pers = all(f, "sx_per"), maxes = all(f, "sx_max");
  const extras: SoldExtra[] = [];
  for (let i = 0; i < names.length && extras.length < 20; i++) {
    if (!names[i]) { if (Number(prices[i]) > 0) return { error: "Each extra needs a name." }; continue; }
    const price_pence = pence(prices[i]);
    if (!price_pence) return { error: `Add a price for “${names[i].slice(0, 60)}”. If it’s free, list it under “What’s included” instead.` };
    extras.push({ id: /^[a-z0-9]{6,12}$/.test(ids[i] ?? "") && !extras.some((x) => x.id === ids[i]) ? ids[i] : Math.random().toString(36).slice(2, 10).padEnd(8, "0"),
      kind: kinds[i] === "transfer" ? "transfer" : "extra", name: names[i].slice(0, 100), about: abouts[i]?.slice(0, 300) || undefined, price_pence,
      per: pers[i] === "booking" ? "booking" : "person", max: int(maxes[i], 1, 10) ?? 1 });
  }
  const nightPrice = pence(f.get("night_price")), nightMax = int(f.get("night_max"), 0, 30) ?? 0;
  if (nightPrice > 0 !== nightMax > 0) return { error: "For extra nights, add both the price and the most nights a guest can add." };
  const notice = int(f.get("notice_days"), 0, 180);
  return { value: { extras, ...(nightPrice ? { night: { price_pence: nightPrice, max: nightMax } } : {}), ...(notice ? { notice_days: notice } : {}), moves: f.get("moves") === "on" } };
}

export function openFromForm(f: FormData): Read<OpenCalendar> {
  const from = String(f.get("open_from") ?? ""), until = String(f.get("open_until") ?? "");
  const weekdays = [...new Set(all(f, "open_weekday").map(Number))].filter((n) => Number.isInteger(n) && n >= 0 && n <= 6).sort();
  const price_pence = pence(f.get("open_price")), deposit_pence = pence(f.get("open_deposit"));
  const early_days = int(f.get("open_early_days"), 0, 365) || undefined, early_off_pence = pence(f.get("open_early_off")) || undefined;
  const range = (a: string, b: string) => isDate(a) && isDate(b) && b >= a;
  const sFrom = all(f, "season_from"), sTo = all(f, "season_to"), sPrice = all(f, "season_price"), sName = all(f, "season_name");
  const seasons: Season[] = [], blocked: { from: string; to: string }[] = [];
  for (let i = 0; i < sFrom.length; i++) {
    if (!sFrom[i] && !sTo[i] && !sPrice[i]) continue;
    if (!range(sFrom[i], sTo[i]) || !pence(sPrice[i])) return { error: "Each season needs a first day, a last day and a price." };
    seasons.push({ name: sName[i]?.slice(0, 60) || undefined, from: sFrom[i], to: sTo[i], price_pence: pence(sPrice[i]) });
  }
  const bFrom = all(f, "block_from"), bTo = all(f, "block_to");
  for (let i = 0; i < bFrom.length; i++) {
    if (!bFrom[i] && !bTo[i]) continue;
    const to = bTo[i] || bFrom[i];
    if (!range(bFrom[i], to)) return { error: "Each blocked time needs a first day, and a last day that isn’t before it." };
    blocked.push({ from: bFrom[i], to });
  }
  const value: OpenCalendar = { on: f.get("open_on") === "on", from: isDate(from) ? from : "", until: isDate(until) ? until : undefined, weekdays,
    places: int(f.get("open_places"), 1, 200) ?? 0, price_pence, deposit_pence, early_days, early_off_pence, seasons: seasons.slice(0, 20), blocked: blocked.slice(0, 40) };
  if (!value.on) return { value };
  if (!value.from) return { error: "Choose the first day guests can arrive." };
  if (value.until && value.until < value.from) return { error: "The last arrival day can’t be before the first." };
  if (!weekdays.length) return { error: "Choose at least one arrival day." };
  if (!value.places) return { error: "Add how many guests you can host at once." };
  if (!price_pence || !deposit_pence) return { error: "Add a price and a deposit." };
  if (!early_days !== !early_off_pence) return { error: "For an early bird price, add both the days ahead and the amount off." };
  const lowest = Math.min(price_pence, ...seasons.map((s) => s.price_pence)) - (early_off_pence ?? 0);
  if (deposit_pence > lowest) return { error: "The deposit can’t be more than your lowest price, after any early bird saving." };
  return { value };
}

export type OpenDate = { start_date: string; end_date: string; capacity: number; price_pp_pence: number; deposit_pp_pence: number; early_price_pp_pence: number | null; early_until: string | null };

/** Every arrival date an open calendar has on sale. Set group dates and blocked times are left out. */
export function openDates(o: OpenCalendar, days: number, today: string, setDates: { start_date: string; end_date: string }[] = []): OpenDate[] {
  if (!o.on || !o.from) return [];
  const out: OpenDate[] = [];
  const last = [addDays(today, OPEN_AHEAD_DAYS), o.until ?? "9"].sort()[0];
  const busy = [...o.blocked.map((b) => ({ from: b.from, to: b.to })), ...setDates.map((d) => ({ from: d.start_date, to: d.end_date }))];
  for (let d = o.from > today ? o.from : addDays(today, 1); d <= last; d = addDays(d, 1)) {
    if (!o.weekdays.includes(new Date(d + "T12:00:00Z").getUTCDay())) continue;
    const end = addDays(d, Math.max(0, days - 1));
    if (busy.some((b) => d <= b.to && end >= b.from)) continue;
    const price = o.seasons.find((s) => d >= s.from && d <= s.to)?.price_pence ?? o.price_pence;
    const early = o.early_days && o.early_off_pence ? addDays(d, -o.early_days) : null;
    out.push({ start_date: d, end_date: end, capacity: o.places, price_pp_pence: price, deposit_pp_pence: o.deposit_pence,
      early_price_pp_pence: early ? price - o.early_off_pence! : null, early_until: early });
  }
  return out;
}

type Bookable = { start_date: string; status: string; book_by?: string | null };
/** The last day a date can be booked: the host's own last day, or the minimum notice, whichever comes first. */
export function lastBookingDay(d: Pick<Bookable, "start_date" | "book_by">, o?: BookingOptions | null): string {
  const byNotice = addDays(d.start_date, -Math.max(1, o?.notice_days ?? 1));
  return d.book_by && d.book_by < byNotice ? d.book_by : byNotice;
}
export const canStillBook = (d: Bookable, o: BookingOptions | null | undefined, on: string) => d.status === "open" && lastBookingDay(d, o) >= on;

/** Today's price for a date: the early bird price until its last day, then the full one. */
export function priceOn(d: { price_pp_pence: number; early_price_pp_pence?: number | null; early_until?: string | null }, on: string): number {
  return d.early_price_pp_pence && d.early_until && on <= d.early_until ? d.early_price_pp_pence : d.price_pp_pence;
}

export const extraLimit = (x: Pick<SoldExtra, "per" | "max">, guests: number) => (x.per === "person" ? x.max * guests : x.max);

/** "abc123:2,def456:1" from the page address. Unknown extras are dropped and amounts are kept within the host's limit. */
export function chosenExtras(text: string | null | undefined, options: BookingOptions | null | undefined, guests: number): BookedExtra[] {
  const want = new Map(String(text ?? "").split(",").map((p) => p.split(":")).map(([id, n]) => [id, Math.floor(Number(n))]));
  return (options?.extras ?? []).flatMap((x) => {
    const qty = Math.min(want.get(x.id) || 0, extraLimit(x, guests));
    return qty > 0 ? [{ id: x.id, name: x.name, kind: x.kind, per: x.per, qty, unit_pence: x.price_pence }] : [];
  });
}
export const extrasParam = (chosen: Record<string, number>) => Object.entries(chosen).filter(([, n]) => n > 0).map(([id, n]) => `${id}:${n}`).join(",");
export const chosenNights = (v: unknown, options: BookingOptions | null | undefined) => (options?.night ? int(v, 0, options.night.max) ?? 0 : 0);

/** Beds for a shared room, whole rooms for a private one. */
export const unitsNeeded = (o: { kind: string; sleeps: number }, guests: number) => (o.kind === "shared" || o.kind === "dorm" ? guests : Math.ceil(guests / Math.max(1, o.sleeps)));

/** Why a booking can't move itself, or null when it can. Moving is only offered while the guest could still cancel for a
 *  full refund, so a move can never be used to get round the cancellation policy. */
export function moveBlock(b: { status: string; on_hold?: boolean; moved_at?: string | null; cancellation_policy: Policy }, start: string, options: BookingOptions | null | undefined, on: string): string | null {
  if (!options?.moves) return "This host doesn’t offer date changes. Ask them in Messages.";
  if (b.status !== "confirmed" || b.on_hold) return "This booking can’t be moved.";
  if (b.moved_at) return "You’ve already moved this booking once.";
  if (percentFor(b.cancellation_policy, daysBetween(on, start)) < 100) return "It’s too close to your start date to move this booking.";
  return null;
}

/** "2 × Airport pickup" lines for a booking, for emails, the host and the guest. */
export function bookedLines(b: { extras?: BookedExtra[] | null; extra_nights?: number | null }): string[] {
  return [...(b.extra_nights ? [`${b.extra_nights} extra night${b.extra_nights === 1 ? "" : "s"}`] : []), ...(b.extras ?? []).map((x) => (x.qty > 1 ? `${x.qty} × ${x.name}` : x.name))];
}
