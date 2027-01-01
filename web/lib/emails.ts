import "server-only";
// Every notification FindYogaRetreats sends. RULE: no guest personal data (names, phone, dates of
// birth, health, messages) in emails. They say what happened and link into the platform.
import { sendEmail, button, rows, p } from "./email";
import { env } from "./env";
import { esc, money, dateRange, longDate } from "./format";
import { refundTable, bookedWithin14Days, type Policy } from "./policy.ts";

const site = (path: string) => `${env.siteUrl}${path}`;

export const INTERMEDIARY =
  "FindYogaRetreats is a booking intermediary, not a package organiser. Your contract for the retreat is with the host. " +
  `We hold your payments securely through Stripe until your retreat starts, or for up to ${env.rates.maxHoldDays} days if you book further ahead.`;
export const INSURANCE_TIP =
  "We recommend separate travel insurance that covers cancellation, medical care and travel disruption. We don’t sell insurance.";

function refundRowsHtml(o: { policy: Policy; startDate: string; deposit: number; total: number; balanceDueDate: string | null }) {
  const fmt = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return rows(refundTable(o).map((r) => [
    r.from && r.to ? `${fmt(r.from)} – ${fmt(r.to)}` : r.to ? `Until ${fmt(r.to)}` : `From ${fmt(r.from!)}`,
    r.percent ? `${r.percent}% back (${r.amounts.map((a) => money(a)).join(", then ")})` : "No refund",
  ]));
}

export interface BookingMailInfo {
  ref: string; retreatTitle: string; startDate: string; endDate: string; total: number; paid: number; deposit: number;
  balanceDueDate: string | null; balanceRule: string; policy: Policy; coolingOffUntil: string | null; extras?: string[]; email: string; hostEmail: string;
}

export async function bookingConfirmed(b: BookingMailInfo) {
  const within14 = bookedWithin14Days(b.startDate);
  await sendEmail(b.email, `Booking confirmed: ${b.retreatTitle}`,
    p(`Your place on <b>${esc(b.retreatTitle)}</b> (${dateRange(b.startDate, b.endDate)}) is confirmed. Reference <b>${b.ref}</b>.`) +
    rows([
      ...(b.extras?.length ? [["You added", b.extras.join(", ")] as [string, string]] : []),
      ["Total", money(b.total)], ["Paid today", money(b.paid)],
      ...(b.balanceDueDate ? [[`Balance due ${longDate(b.balanceDueDate)}`, money(b.total - b.paid)] as [string, string]] : []),
      ...(b.balanceRule === "on_arrival" && b.total > b.paid ? [["Paid to the host on arrival", money(b.total - b.paid)] as [string, string]] : []),
    ]) +
    `<h3 style="font-size:16px;margin:18px 0 4px">If you cancel</h3>` +
    refundRowsHtml({ policy: b.policy, startDate: b.startDate, deposit: b.deposit, total: b.total, balanceDueDate: b.balanceDueDate }) +
    (b.coolingOffUntil
      ? p(`<b>72-hour cooling-off:</b> changed your mind? Cancel before ${new Date(b.coolingOffUntil).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/London" })} (UK time) for a full refund.`)
      : within14 ? p("<b>Booked within 14 days of the start:</b> this booking is non-refundable.") : "") +
    p("<b>Next step:</b> please fill in your pre-arrival form (arrival time, emergency contact, food needs) so your host can get ready for you.") +
    button(site(`/booking/${b.ref}/pre-arrival`), "Fill in the pre-arrival form") +
    p(INSURANCE_TIP) + p(`<small style="color:#6b726d">${INTERMEDIARY}</small>`));
  await sendEmail(b.hostEmail, `You have a new booking for ${b.retreatTitle}`,
    p(`You have a new booking for <b>${esc(b.retreatTitle)}</b>. Guest details are in your dashboard.`) + button(site("/host/bookings"), "Open your bookings"));
}

export const notify = {
  guestMoved: (to: string, title: string, ref: string, when: string, balanceDue: string | null) =>
    sendEmail(to, `New dates for ${title}`, p(`Booking <b>${ref}</b> for ${esc(title)} has moved to <b>${when}</b>. The price is the same.`) +
      (balanceDue ? p(`Your balance is now due by <b>${longDate(balanceDue)}</b>.`) : "") + p("Please fill in your pre-arrival form again with your new travel times.") + button(site(`/booking/${ref}`), "View booking")),
  hostMoved: (to: string, title: string, ref: string, when: string) =>
    sendEmail(to, `A booking for ${title} moved date`, p(`Booking ${ref} for <b>${esc(title)}</b> moved to <b>${when}</b>. The old place is free again.`) + button(site("/host/bookings"), "Open your bookings")),
  hostCancelled: (to: string, title: string, ref: string) =>
    sendEmail(to, `A booking for ${title} was cancelled`, p(`Booking ${ref} for <b>${esc(title)}</b> was cancelled and the place is free again.`) + button(site("/host/bookings?tab=cancelled"), "See bookings")),
  paymentReturned: (to: string, title: string, ref: string, amount: number) =>
    sendEmail(to, `We’ve refunded your payment for ${title}`, p(`We received ${money(amount)} for <b>${esc(title)}</b> (${ref}), but there was no place left to give you, or it was already paid or cancelled. We’ve sent all of it back to your card. Banks usually take 5 to 10 days to show it.`) + button(site(`/booking/${ref}`), "View booking")),
  guestCancelled: (to: string, title: string, ref: string, refund: number, reason?: string, toVoucher = 0) =>
    sendEmail(to, `Booking cancelled: ${title}`, p(`Booking <b>${ref}</b> for ${esc(title)} is cancelled.`) +
      p(refund ? [refund > toVoucher && `We’re refunding <b>${money(refund - toVoucher)}</b> to your card. It usually arrives within 5–10 working days.`, toVoucher && `<b>${money(toVoucher)}</b> is back on your gift voucher, ready to use again.`].filter(Boolean).join(" ") : "Under the cancellation policy you agreed to, no refund is due.") +
      (reason ? p(`Reason: ${esc(reason)}`) : "") + button(site(`/booking/${ref}`), "View booking")),
  balancePaid: (to: string, title: string, ref: string) =>
    sendEmail(to, `Fully paid: ${title}`, p(`Thank you. Booking ${ref} is now fully paid.`) + button(site(`/booking/${ref}`), "View booking")),
  balanceReminder: (to: string, title: string, ref: string, owed: number, due: string, overdue: boolean) =>
    sendEmail(to, overdue ? `Balance overdue: ${title}` : `Balance due soon: ${title}`,
      p(`The balance of <b>${money(owed)}</b> for booking ${ref} ${overdue ? "is overdue" : `is due by ${due}`}.`) + button(site(`/booking/${ref}`), `Pay ${money(owed)}`)),
  preArrival: (to: string, title: string, ref: string) =>
    sendEmail(to, `Getting ready for ${title}`, p("Please fill in your pre-arrival form so your host knows when you’re arriving and what you need.") + button(site(`/booking/${ref}/pre-arrival`), "Open the form") + p(INSURANCE_TIP)),
  scheduleUpdated: (to: string, title: string, ref: string) =>
    sendEmail(to, `Updated schedule: ${title}`, p(`Your host has updated the schedule for <b>${esc(title)}</b>.`) + button(site(`/booking/${ref}/schedule`), "See the schedule")),
  newMessage: (to: string, threadId: string, about: string) =>
    sendEmail(to, `New message about ${about}`, p(`You have a new message about <b>${esc(about)}</b>.`) + button(site(`/messages/${threadId}`), "Read and reply")),
  newAnswer: (to: string, question: string, postId: string) =>
    sendEmail(to, "Your question has a new answer", p(`Someone answered <b>${esc(question)}</b>.`) + button(site(`/community/${postId}#answers`), "Read the answer")),
  newDates: (to: string, hostName: string, title: string, slug: string) =>
    sendEmail(to, `New dates from ${hostName}`, p(`${esc(hostName)} added new dates for <b>${esc(title)}</b>.`) + button(site(`/retreats/${slug}`), "See dates")),
  moderators: (to: string[], subject: string, path: string, line: string) => sendEmail(to, subject, p(esc(line)) + button(site(path), "Open")),
  host: (to: string, subject: string, html: string, path: string, label: string) => sendEmail(to, subject, html + button(site(path), label)),
};
