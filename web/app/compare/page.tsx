import { levelText } from "@/lib/retreat-details";
import { photo, CARD } from "@/lib/photo.ts";
import { Shell } from "@/components/Shell";
import { searchRetreats, fromPrice, TYPE_LABEL } from "@/lib/retreats";
import { money, POLICY_LABEL, dateRange } from "@/lib/format";
import { policySummary } from "@/lib/policy.ts";
import { About } from "@/components/Currency";

export const metadata = { title: "Compare retreats | FindYogaRetreats", robots: { index: false } };

export default async function Compare({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ids = (Array.isArray(sp.ids) ? sp.ids : String(sp.ids ?? "").split(",")).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, 3);
  const list = ids.length ? await searchRetreats({ ids }) : [];
  const rows: [string, (r: (typeof list)[number]) => React.ReactNode][] = [
    ["Where", (r) => [r.location, r.country].filter(Boolean).join(", ")],
    ["Length", (r) => `${r.days} days`],
    ["From", (r) => { const p = fromPrice(r); return p ? <>{money(p)} pp <About pence={p} /></> : "—"; }],
    ["Deposit today", (r) => (r.dates[0] ? money(r.dates[0].deposit_pp_pence) : "—")],
    ["Balance", (r) => (r.balance_rule === "on_arrival" ? "On arrival" : "30 days before")],
    ["Next dates", (r) => r.dates.slice(0, 2).map((d) => dateRange(d.start_date, d.end_date)).join(" · ") || "—"],
    ["Type", (r) => r.types.map((t) => TYPE_LABEL[t]).join(", ") || "—"],
    ["Level", (r) => levelText(r)],
    ["Included", (r) => r.inclusions.join(", ")],
    ["Cancellation", (r) => `${POLICY_LABEL[r.cancellation_policy]}: ${policySummary(r.cancellation_policy)}`],
    ["Host", (r) => <a href={`/hosts/${r.host.slug}`}>{r.host.name}</a>],
  ];
  return (
    <Shell nav="search">
      <main className="wrap app-page">
        <h1>Compare retreats</h1>
        {list.length < 2 ? <p className="muted">Tick “Compare” on up to three retreats in <a href="/search">search</a>, then press “Compare ticked”.</p> : null}
        {list.length > 0 && (
          <div className="table-wrap"><table className="data-table compare-grid">
            <thead><tr><th></th>{list.map((r) => <th key={r.id}><a href={`/retreats/${r.slug}`}>{r.images[0] && <img {...photo(r.images[0], CARD)} alt="" />}<br />{r.title}</a></th>)}</tr></thead>
            <tbody>{rows.map(([label, f]) => <tr key={label}><th>{label}</th>{list.map((r) => <td key={r.id}>{f(r)}</td>)}</tr>)}</tbody>
          </table></div>
        )}
      </main>
    </Shell>
  );
}
