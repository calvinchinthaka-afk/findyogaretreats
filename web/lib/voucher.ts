// Gift vouchers: the rules that don't need a database. Nothing here runs unless GIFT_VOUCHERS is switched on.
import { randomInt } from "node:crypto";

/** No 0, O, 1, I or L, so a code can be read out or copied from paper. 16 of these can't be guessed. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const VOUCHER_COOKIE = "fyr_voucher";
export const VOUCHER_AMOUNTS = [5000, 10000, 25000, 50000, 100000] as const;
const LEAST_CARD = 30; // Stripe won't take less than 30p

export const newCode = (): string => Array.from({ length: 16 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
export const showCode = (code: string): string => code.match(/.{1,4}/g)!.join("-");
/** What someone typed, as we store it. Null if it can't be one of our codes. */
export function cleanCode(typed: string | null | undefined): string | null {
  const c = (typed ?? "").toUpperCase().replace(/[\s-]/g, "");
  return c.length === 16 && [...c].every((x) => LETTERS.includes(x)) ? c : null;
}

/** The voucher pays first and the card pays the rest. */
export function splitWithVoucher(balance: number, due: number): { voucher: number; card: number } {
  let voucher = Math.max(0, Math.min(balance, due));
  const card = due - voucher;
  if (card > 0 && card < LEAST_CARD) voucher = Math.max(0, due - LEAST_CARD);
  return { voucher, card: due - voucher };
}

export interface Gift { amount: number; to: string; from: string; email: string; message: string }
/** The "buy a voucher" form, or null if something is missing or too long. */
export function readGift(f: FormData): Gift | null {
  const raw = (k: string) => String(f.get(k) ?? ""), text = (k: string) => raw(k).replace(/[\u0000-\u001f\u007f]+/g, k === "message" ? " " : "").replace(/ {2,}/g, " ").trim();
  const g = { amount: Number(raw("amount")), to: text("to"), from: text("from"), email: raw("email").trim(), message: text("message") };
  const ok = (VOUCHER_AMOUNTS as readonly number[]).includes(g.amount) && g.to && g.to.length <= 60 && g.from && g.from.length <= 60 && g.message.length <= 140 && g.email.length <= 200 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(g.email);
  return ok ? g : null;
}
