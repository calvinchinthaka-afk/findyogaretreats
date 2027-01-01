import { ModShell } from "@/components/ModShell";
import { refundVoucher, resendVoucher } from "@/app/actions/vouchers";
import { requireAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { longDate, money } from "@/lib/format";
import { admin } from "@/lib/supabase/server";
import type { Voucher } from "@/lib/vouchers";

export const metadata = { title: "Gift vouchers | FindYogaRetreats", robots: { index: false } };
const SAID: Record<string, string> = { sent: "Sent again.", refunded: "Refunded to the card it was bought with." };
const ERR: Record<string, string> = { gone: "That voucher has nothing left to refund, or has been stopped.", email: "The email didn’t send. Please try again.", stripe: "Stripe couldn’t make the refund, so the voucher still works. Please try again, or refund it in Stripe.", sure: "Tick the box to confirm the refund." };
const STATE = { active: "Working", stopped: "Stopped: the buyer’s bank asked for the money back", refunded: "Refunded" };

export default async function Vouchers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const v = await requireAdmin(), sp = await searchParams;
  const { data, error } = env.giftVouchers ? await admin().from("gift_vouchers").select("*").order("created_at", { ascending: false }).limit(200) : { data: [], error: null };
  const list = (data ?? []) as Voucher[], owed = list.filter((x) => x.status === "active").reduce((s, x) => s + x.balance_pence, 0);
  return (
    <ModShell viewer={v} current="/moderate/vouchers">
      <div className="dash-top"><h1>Gift vouchers</h1></div>
      {sp.done && SAID[sp.done] && <p className="notice" role="status">{SAID[sp.done]}</p>}
      {sp.error && <p className="notice error" role="alert">{ERR[sp.error] ?? "Something went wrong. Please try again."}</p>}
      {!env.giftVouchers ? <p className="muted">Gift vouchers are switched off.</p> : error ? <p className="notice error">The database update for vouchers hasn’t been made yet.</p> : (
        <><p className="muted">{list.length ? `${money(owed)} is still to be spent on the ${list.length === 200 ? "latest 200" : list.length} voucher${list.length === 1 ? "" : "s"} here. Keep at least that much in Stripe.` : "None sold yet."}</p>
          {list.map((x) => (
            <div key={x.id} className="panel voucher-item">
              <div><b>{money(x.amount_pence)} for {x.to_name}</b><small className="muted">From {x.from_name}, {x.buyer_email}. Bought {longDate(x.created_at.slice(0, 10))}. Code ending {x.code.slice(-4)}.</small>
                <small>{STATE[x.status]}. {money(x.balance_pence)} left{x.refunded_pence ? `, ${money(x.refunded_pence)} refunded` : ""}.{x.emailed_at ? "" : " The email hasn’t been sent."}</small></div>
              {x.status === "active" && <div className="voucher-do">
                <form action={resendVoucher}><input type="hidden" name="id" value={x.id} /><button className="btn btn-outline btn-sm">Send again</button></form>
                {x.balance_pence > 0 && <form action={refundVoucher}><input type="hidden" name="id" value={x.id} /><label className="small"><input type="checkbox" name="sure" value="yes" required /> I’m sure</label><button className="btn btn-outline btn-sm">Refund {money(x.balance_pence)}</button></form>}
              </div>}
            </div>))}</>
      )}
    </ModShell>
  );
}
