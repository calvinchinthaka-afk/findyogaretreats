import { about, CURRENCIES } from "@/lib/currency.ts";
import { chosenCurrency, currencyGuide } from "@/lib/rates";
import { CurrencySelect } from "./CurrencySelect";

/** "about €1,068", next to a price in pounds. Shows nothing for people who haven't picked a currency. */
export async function About({ pence, note }: { pence: number | null | undefined; note?: boolean }) {
  const text = about(pence ?? 0, await currencyGuide());
  return text ? <span className="about-price">{text}{note ? ". You pay in pounds, and your bank sets the final rate." : ""}</span> : null;
}

/** Choose a currency. Works without scripts too. */
export async function CurrencyPicker({ id }: { id: string }) {
  return (
    <form action="/api/currency" method="post" className="currency">
      <label htmlFor={id}>Show prices in</label>
      <CurrencySelect id={id} value={await chosenCurrency()} options={[["GBP", "£ Pounds"], ...Object.entries(CURRENCIES).map(([k, c]): [string, string] => [k, `${c.sign.trim() === k ? k : c.sign.trim()} ${c.name}`])]} />
      {(await currencyGuide()) && <small>Rough prices, from European Central Bank rates.</small>}
      <noscript><button className="btn btn-outline btn-sm" type="submit">Show</button></noscript>
    </form>
  );
}
