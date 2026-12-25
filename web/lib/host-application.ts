// The questions we ask new hosts. Answers are for our team only (hosts.application).
export const HOST_TYPES: Record<string, [string, string]> = {
  centre: ["Retreat centre", "You own or run the venue"],
  teacher: ["Yoga teacher", "You hire venues for your retreats"],
  school: ["Yoga school", "You run teacher trainings"],
  organiser: ["Organiser", "You arrange retreats with other teachers"],
};
export const PER_YEAR: Record<string, string> = { first: "This is my first", "1-3": "1 to 3", "4-10": "4 to 10", "11-30": "11 to 30", ongoing: "Ongoing, all year" };
export const GROUP_SIZE: Record<string, string> = { "1-8": "Up to 8 guests", "9-15": "9 to 15", "16-25": "16 to 25", "26+": "More than 25" };
export const PRICE_BAND: Record<string, string> = { "u500": "Under £500", "500-1000": "£500 to £1,000", "1000-2000": "£1,000 to £2,000", "2000+": "Over £2,000" };
export const HELP_WANTED = ["Writing my listing", "Photos", "Pricing", "Finding more guests", "Insurance and paperwork", "Finding a venue"];

export type HostApplication = {
  type?: string; per_year?: string; group_size?: string; price_band?: string; next_date?: string; languages?: string; listed_elsewhere?: string;
  help?: string[]; agreed_at?: string;
};

const pick = (f: FormData, k: string, allowed: Record<string, unknown>) => { const v = String(f.get(k) ?? ""); return Object.hasOwn(allowed, v) ? v : undefined; };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || undefined;

export function applicationFromForm(f: FormData, now = new Date()): HostApplication {
  const month = text(f, "next_date", 7);
  return {
    type: pick(f, "host_type", HOST_TYPES), per_year: pick(f, "per_year", PER_YEAR), group_size: pick(f, "group_size", GROUP_SIZE), price_band: pick(f, "price_band", PRICE_BAND),
    next_date: month && /^\d{4}-\d{2}$/.test(month) ? month : undefined,
    languages: text(f, "host_languages", 120), listed_elsewhere: text(f, "listed_elsewhere", 300),
    help: f.getAll("help").map(String).filter((x) => HELP_WANTED.includes(x)),
    agreed_at: f.get("agree") === "on" ? now.toISOString() : undefined,
  };
}

/** Readable answers for the moderator's host page. */
export function applicationRows(a: HostApplication): [string, string][] {
  const rows: [string, string | undefined][] = [
    ["Type of host", a.type && HOST_TYPES[a.type]?.[0]], ["Retreats a year", a.per_year && PER_YEAR[a.per_year]], ["Usual group", a.group_size && GROUP_SIZE[a.group_size]],
    ["Usual price", a.price_band && PRICE_BAND[a.price_band]], ["Next retreat", a.next_date], ["Languages", a.languages], ["Also listed on", a.listed_elsewhere],
    ["Wants help with", a.help?.join(", ")], ["Agreed to host standards", a.agreed_at && new Date(a.agreed_at).toLocaleDateString("en-GB")],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}
