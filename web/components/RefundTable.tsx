import { refundTable, type Policy } from "@/lib/policy.ts";
import { money, longDate } from "@/lib/format";

/** Refunds in pounds by date. Used on listings, checkout and the booking page. */
export function RefundTable(p: { policy: Policy; startDate: string; deposit: number; total: number; balanceDueDate: string | null; bookedOn?: string }) {
  const rows = refundTable(p);
  return (
    <div className="table-wrap"><table className="data-table refund-table">
      <thead><tr><th>If you cancel</th><th>You get back</th></tr></thead>
      <tbody>{rows.map((r, i) => (
        <tr key={i}>
          <td>{r.from && r.to ? `${longDate(r.from)} – ${longDate(r.to)}` : r.to ? `On or before ${longDate(r.to)}` : r.from ? `From ${longDate(r.from)}` : "Any time from now"}</td>
          <td>{r.percent ? <><b>{r.amounts.map((a) => money(a)).join(" → ")}</b> <span className="small muted">({r.percent}%{r.amounts.length > 1 ? ", rising once the balance is paid" : ""})</span></> : <b>Nothing</b>}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
