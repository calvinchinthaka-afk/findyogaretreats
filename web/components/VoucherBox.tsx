import { money } from "@/lib/format";
import { env } from "@/lib/env";
import { showCode, splitWithVoucher } from "@/lib/voucher.ts";
import { applyVoucher } from "@/app/actions/vouchers";

const SAID: Record<string, string> = {
  no: "We don’t know that code. Check it against the email, including any letters that look alike.",
  empty: "There’s nothing left on that voucher, or it’s being used in a payment that hasn’t finished. Unfinished payments let go after about half an hour.",
  wait: "That’s a lot of tries. Please wait 15 minutes, then try again.",
};

/** "Have a gift voucher?" Shows what it takes off, and what's left to pay by card. */
export function VoucherBox({ back, due, voucher, said }: { back: string; due: number; voucher: { code: string; balance: number } | null; said?: string }) {
  if (!env.giftVouchers) return null;
  const s = voucher && splitWithVoucher(voucher.balance, due);
  return (
    <form action={applyVoucher} className="voucher" id="voucher">
      <input type="hidden" name="back" value={back} />
      {said && SAID[said] && <p className="notice error" role="alert">{SAID[said]}</p>}
      {s && s.voucher > 0 ? (
        <p className="notice" role="status"><b>Gift voucher ending {showCode(voucher.code).slice(-4)}.</b> It pays {money(s.voucher)} today{s.card ? ` and your card pays ${money(s.card)}` : ", so there’s nothing to pay by card"}. {voucher.balance > s.voucher ? `${money(voucher.balance - s.voucher)} will be left on it.` : "That uses it up."}
          {" "}<button className="link" type="submit" name="remove" value="1">Don’t use it</button></p>
      ) : (
        <><label htmlFor="vcode">Have a gift voucher?</label>
          <div className="voucher-row"><input id="vcode" name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" maxLength={40} /><button className="btn btn-outline" type="submit">Use it</button></div></>
      )}
    </form>
  );
}
