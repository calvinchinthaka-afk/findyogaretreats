// The activity log in words: what changed (before and after), and one plain sentence for each action.
// Pure functions, so the same rules are used when saving, showing and testing.
import { addDays, dateRange, longDate, money, POLICY_LABEL } from "./format.ts";
import { WEEKDAYS, type BookingOptions } from "./booking-options.ts";
import { detailsRows, TYPE_LABEL } from "./retreat-details.ts";
import type { RetreatContent } from "./types.ts";

export type Change = { what: string; from: string; to: string };
export type ActorRole = "admin" | "moderator" | "host" | "teacher";
export type LogRow = {
  id: string; entity: string; entity_id: string | null; moderator_id: string | null; actor_role: ActorRole | null; host_id: string | null;
  action: string; label: string | null; link: string | null; note: string | null; changes: Change[] | null; created_at: string; last_at: string;
};

/** How long we keep the log. The privacy policy says the same. */
export const KEEP_MONTHS = 12;
const MAX_TEXT = 280, MAX_CHANGES = 60;

const clip = (s: string) => (s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT - 1).trimEnd()}…` : s);
export function say(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return v.map(say).filter(Boolean).join(", ");
  if (typeof v === "object") return Object.values(v).map(say).filter(Boolean).join(", ");
  return String(v).replace(/\r\n?/g, "\n").trim(); // browsers send line breaks their own way
}
/** Reads the same, or is the same list ticked in another order. */
const same = (a: string, b: string) => a === b || (a.length === b.length && a.split(", ").sort().join() === b.split(", ").sort().join());
/** One before-and-after line, or nothing if it reads the same. Compared in full, then shortened. */
export function change(what: string, before: unknown, after: unknown): Change[] {
  const a = say(before), b = say(after);
  if (same(a, b)) return [];
  let from = clip(a), to = clip(b);
  // A change far into a long text would look the same once shortened: start both near the first difference.
  if (from === to) {
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const at = Math.max(0, i - 60); from = `…${clip(a.slice(at))}`; to = `…${clip(b.slice(at))}`;
  }
  return [{ what, from, to }];
}
/** Compares two rows field by field. `private` fields are recorded as changed, without what they say. */
export function compare(before: object | null | undefined, after: object, fields: readonly (readonly [string, string])[], hidden: readonly string[] = []): Change[] {
  const a = (before ?? {}) as Record<string, unknown>, b = after as Record<string, unknown>;
  return fields.flatMap(([k, label]) => {
    if (!(k in b)) return [];
    if (!hidden.includes(k)) return change(label, a[k], b[k]);
    const was = say(a[k]), now = say(b[k]);
    return same(was, now) ? [] : [{ what: label, from: was ? "Set" : "", to: now ? (was ? "Changed" : "Added") : "" }];
  });
}

/** Photos, as a count: addresses of pictures mean nothing to a reader. */
export function photoChange(what: string, before: readonly string[] | null | undefined, after: readonly string[] | null | undefined): Change[] {
  const a = before ?? [], b = after ?? [];
  if (a.length === b.length && a.every((x, i) => x === b[i])) return [];
  const n = (x: number) => `${x} photo${x === 1 ? "" : "s"}`;
  const moved = a.length === b.length && b.every((x) => a.includes(x));
  return [{ what, from: a.length ? n(a.length) : "", to: b.length ? `${n(b.length)} (${moved ? "new order" : a.length ? "changed" : "added"})` : "" }];
}

const FIELDS = [["title", "Title"], ["summary", "Summary"], ["description", "Description"], ["location", "Town"], ["country", "Country"], ["days", "Days"], ["level", "Level"], ["styles", "Styles"], ["inclusions", "What’s included"]] as const;
/** What a host changed in a listing. */
export function listingChanges(before: Partial<RetreatContent> | null | undefined, after: Partial<RetreatContent>): Change[] {
  const a = before ?? {};
  const types = (x?: string[]) => (x ?? []).map((t) => TYPE_LABEL[t] ?? t);
  const balance = (x?: string) => (x ? (x === "on_arrival" ? "Paid to the host on arrival" : "Paid to us 30 days before") : "");
  const da = new Map(detailsRows(a.details ?? {})), db = new Map(detailsRows(after.details ?? {}));
  return [
    ...compare(a, after, FIELDS), ...change("Type", types(a.types), types(after.types)), ...photoChange("Photos", a.images, after.images),
    ...change("Cancellation policy", a.cancellation_policy && POLICY_LABEL[a.cancellation_policy], after.cancellation_policy && POLICY_LABEL[after.cancellation_policy]),
    ...change("Balance", balance(a.balance_rule), balance(after.balance_rule)),
    ...[...new Set([...da.keys(), ...db.keys()])].flatMap((k) => (!a.details && k === "Booking" ? [] : change(k, da.get(k), db.get(k)))),
  ].slice(0, MAX_CHANGES);
}

export type DateRow = { id?: string; start_date: string; end_date: string; capacity: number; price_pp_pence: number; deposit_pp_pence: number; status: string; early_price_pp_pence?: number | null; early_until?: string | null; book_by?: string | null };
const dateText = (d: DateRow) => [
  `${money(d.price_pp_pence)} each`, `deposit ${money(d.deposit_pp_pence)}`, `${d.capacity} place${d.capacity === 1 ? "" : "s"}`, d.status,
  d.early_price_pp_pence && d.early_until ? `early bird ${money(d.early_price_pp_pence)} until ${longDate(d.early_until)}` : "", d.book_by ? `book by ${longDate(d.book_by)}` : "",
].filter(Boolean).join(", ");
/** Dates and prices: one line for each date that was added, changed or taken off. */
export function dateChanges(before: DateRow[], after: DateRow[]): Change[] {
  const old = new Map(before.map((d) => [d.id, d])), keep = new Set(after.map((d) => d.id).filter(Boolean));
  return [
    ...after.flatMap((d) => {
      const was = d.id ? old.get(d.id) : undefined, days = dateRange(d.start_date, d.end_date);
      if (!was) return [{ what: days, from: "", to: dateText(d) }];
      const moved = was.start_date !== d.start_date || was.end_date !== d.end_date;
      return change(moved ? dateRange(was.start_date, was.end_date) : days, dateText(was), moved ? `${days}: ${dateText(d)}` : dateText(d));
    }),
    ...before.filter((d) => !keep.has(d.id)).map((d) => ({ what: dateRange(d.start_date, d.end_date), from: dateText(d), to: "" })),
  ].slice(0, MAX_CHANGES);
}

export type RoomRow = { id?: string; name: string; description?: string | null; supplement_pence: number; kind?: string; bed?: string | null; sleeps?: number; size_m2?: number | null; quantity?: number | null; features?: string[]; photos?: string[]; active?: boolean };
const roomText = (r: RoomRow) => [r.kind, r.bed, r.sleeps && `sleeps ${r.sleeps}`, r.size_m2 && `${r.size_m2} m²`, r.supplement_pence ? `${money(r.supplement_pence)} extra` : "no extra cost", r.quantity && `${r.quantity} of them`, r.features?.join(", ")].filter(Boolean).join(", ");
export function roomChanges(before: RoomRow[], after: RoomRow[]): Change[] {
  const shown = before.filter((r) => r.active !== false), old = new Map(shown.map((r) => [r.id, r])), keep = new Set(after.map((r) => r.id).filter(Boolean));
  return [
    ...after.flatMap((r) => {
      const was = r.id ? old.get(r.id) : undefined;
      if (!was) return [{ what: `Room: ${r.name}`, from: "", to: roomText(r) }];
      return [...change("Room name", was.name, r.name), ...change(`Room: ${r.name}`, roomText(was), roomText(r)), ...change(`Room: ${r.name}, description`, was.description, r.description), ...photoChange(`Room: ${r.name}, photos`, was.photos, r.photos)];
    }),
    ...shown.filter((r) => !keep.has(r.id)).map((r) => ({ what: `Room: ${r.name}`, from: roomText(r), to: "" })),
  ].slice(0, MAX_CHANGES);
}

const TEACHER = [["display_name", "Name"], ["tagline", "Short line"], ["styles", "Styles"], ["location", "Location"], ["country", "Country"], ["expertise", "Known for"], ["years_teaching", "Years teaching"], ["languages", "Languages"], ["story", "Story"], ["programmes", "Programmes"], ["social", "Social pages"], ["photo_url", "Photo"]] as const;
type TeacherRow = { certifications?: { name: string }[] | null; media?: { photos?: { url: string }[]; videos?: { url: string }[] } | null };
export function teacherChanges(before: object, after: object): Change[] {
  const a = before as TeacherRow, b = after as TeacherRow, urls = (x?: { url: string }[]) => (x ?? []).map((i) => i.url);
  return [...compare(before, after, TEACHER, ["photo_url"]), ...change("Certificates listed", a.certifications?.map((c) => c.name), b.certifications?.map((c) => c.name)),
    ...photoChange("Pictures", urls(a.media?.photos), urls(b.media?.photos)), ...change("Videos", urls(a.media?.videos), urls(b.media?.videos))];
}

/** Extras, extra nights, notice, moving dates and the open-all-year calendar. */
export function ruleChanges(before: BookingOptions | null | undefined, after: BookingOptions | null | undefined): Change[] {
  const a = before ?? {}, b = after ?? {}, open = (o: BookingOptions) => (o.open?.on ? o.open : undefined);
  const extras = (o: BookingOptions) => (o.extras ?? []).map((x) => `${x.name} (${money(x.price_pence)} per ${x.per}${x.max > 1 ? `, up to ${x.max}` : ""}${x.about ? `: ${x.about}` : ""})`);
  const oa = open(a), ob = open(b), days = (x?: number) => (x ? `${x} day${x === 1 ? "" : "s"}` : "");
  return [
    ...change("Extras and transfers", extras(a), extras(b)), ...change("Extra nights", a.night && `${money(a.night.price_pence)} a night, up to ${a.night.max}`, b.night && `${money(b.night.price_pence)} a night, up to ${b.night.max}`),
    ...change("Notice needed", days(a.notice_days), days(b.notice_days)), ...change("Guests can move their date", !!a.moves, !!b.moves),
    ...change("Open all year", !!oa, !!ob), ...change("Open calendar price", oa && money(oa.price_pence), ob && money(ob.price_pence)), ...change("Open calendar deposit", oa && money(oa.deposit_pence), ob && money(ob.deposit_pence)),
    ...change("Open calendar places", oa?.places, ob?.places), ...change("Arrival days", oa?.weekdays.map((d) => WEEKDAYS[d]), ob?.weekdays.map((d) => WEEKDAYS[d])),
    ...change("Open from", oa?.from && longDate(oa.from), ob?.from && longDate(ob.from)), ...change("Open until", oa?.until && longDate(oa.until), ob?.until && longDate(ob.until)),
    ...change("Early booking discount", oa?.early_days && `${money(oa.early_off_pence ?? 0)} off, ${days(oa.early_days)} ahead`, ob?.early_days && `${money(ob.early_off_pence ?? 0)} off, ${days(ob.early_days)} ahead`),
    ...change("Season prices", oa?.seasons.map((s) => `${s.name ? `${s.name}, ` : ""}${dateRange(s.from, s.to)}: ${money(s.price_pence)}`), ob?.seasons.map((s) => `${s.name ? `${s.name}, ` : ""}${dateRange(s.from, s.to)}: ${money(s.price_pence)}`)),
    ...change("Blocked dates", oa?.blocked.map((s) => dateRange(s.from, s.to)), ob?.blocked.map((s) => dateRange(s.from, s.to))),
  ];
}

/** Two saves close together become one line: the first "before" and the latest "after". */
export function mergeChanges(old: Change[] | null | undefined, now: Change[]): Change[] {
  const out = (old ?? []).map((c) => ({ ...c }));
  for (const c of now) {
    const was = out.find((x) => x.what === c.what);
    if (was) was.to = c.to; else out.push({ ...c });
  }
  return out.filter((c) => c.from !== c.to).slice(0, MAX_CHANGES);
}

const CHECK: Record<string, string> = { certificate: "teaching certificate", insurance: "insurance", other_insurance: "other insurance", venue_call: "venue call", id: "ID", bank: "bank" };
const SENT: Record<string, string> = { certificate: "Sent a teaching certificate for", insurance: "Sent insurance papers for", other_insurance: "Sent other insurance papers for", venue_call: "Asked for a venue call for" };
const THING: Record<string, string> = {
  retreat: "the listing", host: "the host", booking: "booking", article: "the article", merch: "a merch design", contact: "a contact message", report: "a report", message: "", profile: "", issue: "", ad: "the advert from",
  picture: "", community_post: "a community question", community_answer: "a community answer", community_posts: "a community question", community_answers: "a community answer", teacher: "the teacher page for", venue: "the venue", thread: "", schedule: "the schedule for",
};
const DID: Record<string, string> = {
  // Staff
  "voucher.voucher_resend": "Sent again the", "voucher.voucher_refund": "Refunded",
  "retreat.approve": "Approved", "retreat.changes": "Asked for changes to", "retreat.reject": "Rejected", "retreat.remarks": "Sent remarks about", "retreat.unpublish": "Unpublished", "retreat.republish": "Put back live", "retreat.delete": "Removed",
  "host.suspend": "Suspended", "host.reinstate": "Reinstated", "host.update": "Changed settings for", "host.changes_checked": "Checked the latest changes by", "booking.hold": "Put money on hold for", "booking.release_hold": "Released held money for", "booking.cancel_full_refund": "Cancelled, with a full refund,", "booking.guest_cancel": "Cancelled, for the guest,", "booking.guest_move": "Moved the date, for the guest, of",
  "message.keep_back": "Kept back a message in a conversation with", "message.deliver": "Delivered a message in a conversation with", "message.seen": "Checked a message in a conversation with", "picture.pass": "Checked a picture from", "picture.take_down": "Took down a picture from", "article.publish": "Published", "article.save": "Saved a draft of", "article.unpublish": "Unpublished", "merch.live": "Put on sale", "merch.draft": "Sent back", "contact.handled": "Marked as handled", "contact.new": "Marked as new",
  "issue.create": "Started", "issue.edit": "Edited", "issue.publish": "Published", "issue.unpublish": "Unpublished", "ad.edit": "Updated", "thread.reply": "Replied to", "thread.wrote": "Wrote to",
  live: "Allowed", removed: "Removed", reported: "Reported", accept: "Chose the best answer to",
  // Hosts and teachers
  "retreat.create": "Started", "retreat.edit": "Edited", "retreat.submit": "Sent for review", "retreat.dates": "Changed dates or prices for", "retreat.rooms": "Changed rooms for", "retreat.rules": "Changed extras or booking rules for",
  "retreat.calendar": "Changed the open calendar for", "retreat.archive": "Archived", "retreat.team": "Changed the teachers on", "retreat.withdraw": "Took back from review", "retreat.join": "Said yes to teaching on", "retreat.decline": "Said no to teaching on", "retreat.leave": "Stopped teaching on", "host.apply": "Applied to be a host as", "host.profile": "Edited the host profile for", "booking.host_cancel": "Cancelled, with a full refund,",
  "booking.arrange": "Changed a room or note for", "teacher.create": "Added", "teacher.edit": "Edited", "teacher.remove": "Removed", "venue.create": "Added", "venue.edit": "Edited", "schedule.save": "Saved", "schedule.publish": "Published",
  "merch.create": "Made", "merch.edit": "Edited", "merch.approve": "Approved", "community_post.ask": "Asked", "community_answer.answer": "Wrote",
};
/** What happened, in plain words: the verb, and the thing it was done to. */
export function sentence(l: Pick<LogRow, "entity" | "action" | "label">): { did: string; name: string } {
  const name = l.label?.trim() ?? "";
  const check = l.entity === "host" ? l.action.match(/^(certificate|insurance|other_insurance|venue_call|id|bank)_(pass|fail|sent)$/) : null;
  if (check) return { did: check[2] === "sent" ? SENT[check[1]] ?? "Sent papers for" : `${check[2] === "pass" ? "Passed" : "Failed"} the ${CHECK[check[1]]} check for`, name: name || "a host" };
  if (l.entity === "host" && l.action === "payout_setup") return { did: "Started payout setup for", name: name || "a host" };
  if (l.entity === "schedule" && l.action === "download") return { did: "Downloaded the guest list for", name: name || "a retreat" };
  const phone = l.entity === "profile" && { two_step_add: "Added a phone for two-step login:", two_step_remove: "Removed a phone from two-step login:", two_step_reset: "Reset two-step login for" }[l.action];
  if (phone) return { did: phone, name: name || "someone" };
  if (l.entity === "profile" && l.action.startsWith("role_")) return { did: "Changed staff access for", name: name || "someone" };
  const verb = DID[`${l.entity}.${l.action}`] ?? DID[l.action] ?? l.action.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
  const thing = THING[l.entity] ?? l.entity.replaceAll("_", " ");
  return { did: [verb, name && ["merch", "contact"].includes(l.entity) ? `${thing} from` : name && /^community_/.test(l.entity) ? `${thing}:` : thing].filter(Boolean).join(" "), name };
}

/** Where to open the thing, for staff. Rows can also carry their own link. */
export function linkFor(l: Pick<LogRow, "entity" | "entity_id" | "label" | "link"> & { host_id?: string | null }): string | null {
  if (l.link) return l.link.startsWith("/") && !l.link.startsWith("//") ? l.link : null;
  const id = l.entity_id;
  switch (l.entity) {
    case "retreat": return id && `/moderate/retreats/${id}`;
    case "venue": return l.host_id ? `/moderate/hosts/${l.host_id}` : null;
    case "schedule": return id && `/schedule/${id}`;
    case "host": return id && `/moderate/hosts/${id}`;
    case "voucher": return "/moderate/vouchers";
    case "booking": return l.label ? `/moderate/bookings?q=${encodeURIComponent(l.label)}` : "/moderate/bookings";
    case "article": return id && !/^0{8}-/.test(id) ? `/moderate/magazine?edit=${id}` : "/moderate/magazine";
    case "issue": return id && `/moderate/issues/${id}`;
    case "ad": return id && `/moderate/ads#ad-${id}`;
    case "merch": return "/moderate/merch";
    case "contact": return "/moderate/contact";
    case "report": return "/moderate/reports";
    case "profile": return "/moderate/team";
    case "community_post": case "community_posts": return id && `/community/${id}`;
    case "community_answer": case "community_answers": return "/moderate/community";
    case "thread": return id && `/messages/${id}`;
    default: return null;
  }
}

// ---------------------------------------------------------------------------
// Times, always as UK clock time
// ---------------------------------------------------------------------------
const uk = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", ...o });
export const clock = (t: string) => uk({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
export const dayName = (t: string) => uk({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(t));
export const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** The moment a UK day starts, as UTC. Summer time moves it an hour. */
export function dayStart(day: string): string {
  const guess = new Date(`${day}T00:00:00Z`);
  const hour = Number(uk({ hour: "2-digit", hourCycle: "h23" }).format(guess));
  return new Date(guess.getTime() - hour * 3600_000).toISOString();
}
export const dayEnd = (day: string) => dayStart(addDays(day, 1));
