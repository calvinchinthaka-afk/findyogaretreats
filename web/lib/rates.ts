import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { CURRENCY_COOKIE, parseEcb, perPound, pickCurrency, type Guide, type Rates } from "./currency.ts";

// The European Central Bank publishes its rates once every working day, free, for anyone to use.
// Our server asks for the list. Nothing about the visitor is sent.
const LIST = process.env.RATES_URL || "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
const HOLD = 6 * 3600_000, TOO_OLD = 10 * 86400_000;
let kept: Rates | null = null, asked = 0, asking: Promise<void> | null = null;

async function ask(): Promise<void> {
  asked = Date.now();
  try {
    const r = await fetch(LIST, { signal: AbortSignal.timeout(2500), cache: "no-store" });
    const list = r.ok ? parseEcb(await r.text()) : null;
    if (list) kept = list; else console.error("[rates] no list", r.status);
  } catch (e) { console.error("[rates]", (e as Error).message); }
}

/** Yesterday's list is used while a new one is fetched, so nobody waits for it. After ten days we show pounds only. */
async function rates(): Promise<Rates | null> {
  const due = Date.now() - asked > (kept ? HOLD : 60_000);
  if (due && !asking) asking = ask().finally(() => { asking = null; });
  if (!kept && asking) await asking;
  return kept && Date.now() - Date.parse(kept.date) < TOO_OLD ? kept : null;
}

/** The currency this visitor picked and today's rate. Null for pounds, or when there's no rate to use. */
export const currencyGuide = cache(async (): Promise<Guide | null> => {
  const code = pickCurrency((await cookies()).get(CURRENCY_COOKIE)?.value);
  if (!code) return null;
  const list = await rates(), n = list && perPound(list, code);
  return n ? { code, perPound: n } : null;
});
export const chosenCurrency = cache(async (): Promise<string> => pickCurrency((await cookies()).get(CURRENCY_COOKIE)?.value) ?? "GBP");
