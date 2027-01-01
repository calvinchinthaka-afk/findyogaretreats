import { NextResponse } from "next/server";
import { CURRENCY_COOKIE, pickCurrency } from "@/lib/currency.ts";
import { safePath } from "@/lib/safe-next.ts";

/** Remembers the currency someone picked, then goes back to the page they were on. */
export async function POST(req: Request) {
  const form = await req.formData(), code = pickCurrency(String(form.get("currency") ?? ""));
  let back = "/";
  try { const from = new URL(req.headers.get("referer") ?? "/", req.url); back = from.pathname + from.search; } catch { /* the home page will do */ }
  const res = NextResponse.redirect(new URL(safePath(back, "/"), req.url), 303);
  if (code) res.cookies.set(CURRENCY_COOKIE, code, { maxAge: 365 * 86400, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  else res.cookies.delete(CURRENCY_COOKIE);
  return res;
}
