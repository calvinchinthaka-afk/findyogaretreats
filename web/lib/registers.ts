// Teacher registers a host can name, with the public page where our team looks them up.
export const REGISTERS: Record<string, { name: string; url: string | null }> = {
  ya: { name: "Yoga Alliance", url: "https://yogaalliance.org/?p=1896" },
  yap: { name: "Yoga Alliance Professionals (Yoga Pros, UK)", url: "https://www.yogaallianceprofessionals.org/" },
  bwy: { name: "British Wheel of Yoga", url: "https://bwy.org.uk/explore/finding-your-yoga/" },
  other: { name: "Another register", url: null },
  none: { name: "Not on a register", url: null },
};
export const INSURANCES = ["Travel", "Contents", "Buildings", "Professional indemnity", "Employers’ liability", "Vehicle", "Other"];

export type CheckDetails = { register?: string; number?: string; insurer?: string; policy?: string; starts?: string; kind?: string };

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** What the host told us about a document, in one line. */
export const checkLine = (d?: CheckDetails | null): string => [
  d?.kind && (d.kind === "Other" ? "Other insurance" : `${d.kind} insurance`), d?.register && REGISTERS[d.register]?.name, d?.number && `Number ${d.number}`, d?.insurer && `Insurer: ${d.insurer}`, d?.policy && `Policy ${d.policy}`, d?.starts && `Starts ${day(d.starts)}`,
].filter(Boolean).join(" · ");
