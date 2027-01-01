import type { Metadata } from "next";
import ContentRoute, { generateMetadata as contentMeta } from "../[page]/page";
import { Shell } from "@/components/Shell";
import { BotTrap } from "@/components/BotTrap";
import { buyVoucher } from "@/app/actions/vouchers";
import { simulatePayments } from "@/lib/bookings";
import { env } from "@/lib/env";
import { money } from "@/lib/format";
import { VOUCHER_AMOUNTS } from "@/lib/voucher.ts";

const page = Promise.resolve({ page: "gift-cards" });
export async function generateMetadata(): Promise<Metadata> {
  return env.giftVouchers ? { title: "Yoga Retreat Gift Vouchers | FindYogaRetreats", description: "Give a yoga retreat gift voucher from £50 to £1,000. We email it to you with your message, and it can be used towards any retreat booked on the site.", alternates: { canonical: "/gift-cards" } } : contentMeta({ params: page });
}
const ERR: Record<string, string> = { details: "Please fill in both names and your email, and keep the message under 140 characters.", busy: "We can’t take your order just now. Please try again in a few minutes." };

/** Until vouchers are switched on, this is still the "coming soon" page. */
export default async function GiftCards({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!env.giftVouchers) return <ContentRoute params={page} />;
  const sp = await searchParams;
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 760 }}>
        <h1>Yoga retreat gift vouchers</h1>
        {sp.sent ? <p className="notice" role="status"><b>Thank you.</b> We’re emailing the voucher to you now. If it isn’t there in ten minutes, check your junk folder, then <a href="/contact">tell us</a>.</p>
          : <p className="muted">Choose an amount and add a message. We email the voucher to you, to forward or print.</p>}
        {sp.cancelled && <p className="notice">You left before paying, so nothing was charged.</p>}
        {sp.error && <p className="notice error" role="alert">{ERR[sp.error] ?? ERR.busy}</p>}
        {simulatePayments() && <p className="notice warn"><b>Demo mode:</b> no card is charged. Payment is simulated.</p>}
        <form action={buyVoucher} className="panel" id="giftForm">
          <BotTrap />
          <fieldset className="gift-amounts"><legend>Amount</legend>{VOUCHER_AMOUNTS.map((a) => <label key={a}><input type="radio" name="amount" value={a} defaultChecked={a === 10000} required /><span>{money(a)}</span></label>)}</fieldset>
          <div className="form-grid">
            <div className="fld"><label htmlFor="gTo">Who it’s for</label><input id="gTo" name="to" maxLength={60} required /></div>
            <div className="fld"><label htmlFor="gFrom">Your name</label><input id="gFrom" name="from" maxLength={60} autoComplete="name" required /></div>
            <div className="fld full"><label htmlFor="gEmail">Your email</label><input id="gEmail" name="email" type="email" maxLength={200} autoComplete="email" required /><span className="hint">We send the voucher here</span></div>
            <div className="fld full"><label htmlFor="gMsg">Your message (optional)</label><textarea id="gMsg" name="message" maxLength={140} /><span className="hint">Up to 140 characters</span></div>
          </div>
          <button className="btn btn-primary mt-2" type="submit">Continue to pay</button>
        </form>
        <section className="prose mt-2"><h2>Good to know</h2>
          <ul>
            <li>It can go towards any retreat booked and paid for on this site. Money left over stays on the voucher.</li>
            <li>It can’t be used for the part of a price that’s paid to the host on arrival.</li>
            <li>If a booking paid by voucher is refunded, that part goes back on the voucher.</li>
            <li>Keep the code safe. Anyone who has it can spend it.</li>
          </ul></section>
      </main>
    </Shell>
  );
}
