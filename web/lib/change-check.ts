// What a host or teacher does is flagged for a moderator, apart from things that already have a queue of their own.
type Row = { entity: string; action: string; host_id: string | null; last_at: string; host?: { trust_status?: string } | null };

// Listing text and photos wait for approval, documents are in the verification queue, merch and Community posts have
// their own pages, and bookings and messages are between one guest and the host. Anything not named here is flagged.
const ELSEWHERE = [/^retreat\.(edit|submit|withdraw|decline)$/, /^host\.(.+_sent|payout_setup)$/, /^schedule\.download$/, /^(merch|community_post|community_answer|booking|thread)\./];
export const needsCheck = (r: Row): boolean => !ELSEWHERE.some((x) => x.test(`${r.entity}.${r.action}`));

/** What is still waiting, by host. Trusted hosts are left out. A moderator checks a host up to a moment in time; anything later waits again. */
export function waitingChanges<T extends Row>(rows: readonly T[], marks: readonly { host_id: string | null; last_at: string }[]): Map<string, T[]> {
  const done = new Map<string, number>(), out = new Map<string, T[]>();
  for (const m of marks) if (m.host_id) done.set(m.host_id, Math.max(done.get(m.host_id) ?? 0, Date.parse(m.last_at)));
  for (const r of rows) if (r.host_id && r.host?.trust_status !== "trusted" && needsCheck(r) && Date.parse(r.last_at) > (done.get(r.host_id) ?? 0)) out.set(r.host_id, [...(out.get(r.host_id) ?? []), r]);
  return out;
}
