// "Report a problem": open to everyone, signed in or not. Reports are kept with the contact messages, under their own topic.
export const REPORT_KINDS: Record<string, string> = {
  scam: "A scam, or someone asking for money outside the site", unsafe: "Someone may be unsafe or in danger", photos: "Fake, stolen or wrong photos", false_info: "False or misleading information",
  contact: "Someone sharing contact details to avoid the site", abuse: "Abuse, hate or harassment", illegal: "Something else illegal", other: "Something else",
};
export type Report = { kind: string; page: string; what: string; email: string; name: string };
export const REPORT_TOPIC = "report";

/** The path of a page on our own site, without anything after ? or #. Anything else gives "". */
export function samePage(link: string | null | undefined, site: string): string {
  if (!link) return "";
  try {
    const u = new URL(link, site);
    return u.host === new URL(site).host && /^https?:$/.test(u.protocol) && u.pathname !== "/report" ? u.pathname.slice(0, 300) : "";
  } catch { return ""; }
}

export function readReport(f: FormData): { value: Report } | { error: "robot" | "kind" | "what" | "email" } {
  const t = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  if (t("website", 10)) return { error: "robot" };
  const value = { kind: t("kind", 20), page: samePage(t("page", 400), "https://site.invalid"), what: t("what", 4000), email: t("email", 200), name: t("name", 120) };
  if (!Object.hasOwn(REPORT_KINDS, value.kind)) return { error: "kind" };
  if (value.what.length < 5) return { error: "what" };
  if (value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) return { error: "email" };
  return { value };
}

/** Kept as plain text in one field: the reason, the page, then what they wrote. */
export const reportText = (r: Report): string => `${REPORT_KINDS[r.kind]}\nPage: ${r.page || "not given"}\n\n${r.what}`;
export function fromText(message: string): { reason: string; page: string; what: string } {
  const [reason = "", page = "", , ...rest] = message.split("\n");
  return { reason, page: samePage(page.replace(/^Page: (not given)?/, ""), "https://site.invalid"), what: rest.join("\n") };
}
