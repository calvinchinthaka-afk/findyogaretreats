import type { Check } from "@/components/VerifiedBadge";

export type Cert = { name: string; body?: string; verified?: boolean };
export type VerificationRow = { host_id: string; type: string; status: string; note: string | null; checked_at: string | null; expires_at: string | null };

const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null);

/**
 * Turn a teacher's certificates and their host's checks into plain-English lines for the Verified badge.
 * `added` is a teacher whose page was made by a host. The host's certificate, ID and insurance say nothing
 * about that teacher, so only certificates our team has checked for them by name count.
 */
export function teacherChecks(certs: Cert[], allRows: VerificationRow[], added = false) {
  const rows = added ? [] : allRows;
  const passed = (type: string) => rows.filter((r) => r.type === type && r.status === "passed").sort((a, b) => (b.checked_at ?? "").localeCompare(a.checked_at ?? ""))[0];
  const checks: Check[] = [];
  const seen = passed("certificate"); // our team has checked a certificate; with several listed we can't say which one
  for (const c of certs) {
    const body = c.body ?? (/yoga alliance/i.test(c.name) ? "Yoga Alliance" : null);
    checks.push({ label: c.name.replace(/^Yoga Alliance\s*/i, "") || c.name, ok: !!c.verified || (certs.length === 1 && !!seen),
      detail: body ? `Teaching certificate checked with ${body}` : "Teaching certificate checked with the school that issued it" });
  }
  if (seen && certs.length !== 1 && !certs.some((c) => c.verified)) checks.push({ label: "Teaching certificate", ok: true, detail: "Our team has checked a teaching certificate for this teacher" });
  const ins = passed("insurance");
  checks.push({ label: "Public liability insurance", ok: !!ins, detail: ins?.expires_at ? `Certificate seen, valid until ${date(ins.expires_at)}` : "Insurance certificate seen" });
  const id = passed("id") ?? passed("bank");
  checks.push({ label: "Identity", ok: !!id, detail: "Identity and bank account checked by Stripe, our payment provider" });
  const venue = passed("venue_call");
  if (venue) checks.push({ label: "Venue", ok: true, detail: "Video walk-through of the venue with our team" });
  const last = rows.filter((r) => r.status === "passed" && r.checked_at && r.type !== "other_insurance").map((r) => r.checked_at!).sort().pop() ?? null;
  return { checks, checkedOn: date(last) };
}
