// What each member of staff may use. Admins can use everything; a moderator only has the areas ticked for them.
export const AREAS = [
  { key: "retreats", label: "Retreats", about: "Approve, send back, unpublish and remove listings" },
  { key: "hosts", label: "Hosts", about: "Check documents and calls, suspend hosts and see their activity" },
  { key: "bookings", label: "Bookings", about: "See bookings and guest details, and put money on hold" },
  { key: "community", label: "Community", about: "Check posts, answers and reports" },
  { key: "magazine", label: "Magazine and Journal", about: "Issues, articles, adverts and merch" },
  { key: "messages", label: "Messages", about: "Contact messages, reports, and conversations between guests and hosts" },
] as const;
export type Area = (typeof AREAS)[number]["key"];

const KEYS = AREAS.map((a) => a.key) as Area[];
export const isArea = (x: unknown): x is Area => KEYS.includes(x as Area);
export const areaLabel = (a: Area) => AREAS.find((x) => x.key === a)!.label;

/** The areas someone can use, from their roles and ticks. Ticks without the moderator role count for nothing. */
export function areasOf(roles: readonly string[] | null | undefined, ticked: readonly string[] | null | undefined): Area[] {
  if (roles?.includes("admin")) return [...KEYS];
  if (!roles?.includes("moderator")) return [];
  return KEYS.filter((k) => ticked?.includes(k));
}

/** Which staff pages need which area. "admin" pages are for admins only; pages not listed are for all staff. */
const PAGES: [string, Area | "admin"][] = [
  ["/moderate/retreats", "retreats"], ["/moderate/hosts", "hosts"], ["/moderate/pictures", "hosts"], ["/moderate/changes", "hosts"], ["/moderate/bookings", "bookings"], ["/moderate/community", "community"], ["/moderate/contact", "messages"], ["/moderate/reports", "messages"], ["/moderate/flagged", "messages"],
  ["/moderate/issues", "magazine"], ["/moderate/ads", "magazine"], ["/moderate/magazine", "magazine"], ["/moderate/merch", "magazine"], ["/moderate/team", "admin"], ["/moderate/vouchers", "admin"],
  ["/messages/", "messages"], ["/schedule/", "bookings"], ["/booking/", "bookings"],
];
/** Can someone with these areas open this page? Used for menus and links; every page also checks for itself. */
export function opens(path: string, areas: readonly Area[], isAdmin: boolean): boolean {
  const need = PAGES.find(([p]) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`) || path.startsWith(`${p}?`) || path.startsWith(`${p}#`))?.[1];
  return isAdmin || !need || (need !== "admin" && areas.includes(need));
}

/** In words, for the team page and the record of who changed what. */
export function accessText(roles: readonly string[] | null | undefined, ticked: readonly string[] | null | undefined): string {
  if (roles?.includes("admin")) return "Admin: everything";
  if (!roles?.includes("moderator")) return "No staff access";
  const a = areasOf(roles, ticked);
  return `Moderator: ${a.length === KEYS.length ? "all areas" : a.length ? a.map(areaLabel).join(", ") : "no areas yet"}`;
}

/** A moderator who is also a host never decides on their own account: someone else on the team does. An admin may be the only one there is. */
export const ownCase = (v: { id: string; profile: { roles: readonly string[] } }, hostUserId: string | null | undefined): boolean =>
  !!hostUserId && hostUserId === v.id && !v.profile.roles.includes("admin");
