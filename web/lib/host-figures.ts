// The sums on a host's dashboard.
export interface PayoutRow { amount_pence: number; reversed_pence: number; status: string; release_date: string; released_at: string | null }
export interface MonthRow { month: string; paid: number; coming: number }

const shift = (month: string, n: number) => { const [y, m] = month.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };

/** What was paid, and what is due, month by month. A payment that is running late counts as due this month. */
export function earningsByMonth(rows: PayoutRow[], today: string, back = 5, ahead = 6): MonthRow[] {
  const now = today.slice(0, 7), out: MonthRow[] = Array.from({ length: back + ahead + 1 }, (_, i) => ({ month: shift(now, i - back), paid: 0, coming: 0 }));
  for (const p of rows) {
    const net = p.amount_pence - p.reversed_pence, due = p.release_date.slice(0, 7);
    if (p.status === "released") { const m = out.find((x) => x.month === (p.released_at ?? p.release_date).slice(0, 7)); if (m) m.paid += net; }
    else if (p.status === "scheduled") { const m = out.find((x) => x.month === (due < now ? now : due)); if (m) m.coming += net; }
  }
  return out;
}

/** Leaves out empty months at either end. This month and the next two always show. */
export function trimMonths(rows: MonthRow[], now: string): MonthRow[] {
  const used = (m: MonthRow) => m.paid + m.coming > 0, i = rows.findIndex((m) => m.month === now);
  const first = rows.findIndex(used), last = rows.findLastIndex(used);
  return rows.slice(first < 0 ? i : Math.min(first, i), Math.max(last, i + 2) + 1);
}

export function places(dates: { capacity: number; spots_left: number }[]) {
  const total = dates.reduce((s, d) => s + d.capacity, 0), left = dates.reduce((s, d) => s + d.spots_left, 0);
  return { sold: total - left, total, left, pct: total ? Math.round(((total - left) / total) * 100) : 0 };
}
