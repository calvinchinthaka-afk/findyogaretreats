// How many of each thing one person can send, [how many, in how many minutes]. Plenty for real people; it stops floods.
export const LIMITS = { post: [6, 60], answer: [20, 60], message: [30, 60], conversation: [15, 1440], advert: [3, 60] } as const satisfies Record<string, readonly [number, number]>;
export type Limit = keyof typeof LIMITS;

export const since = (kind: Limit, now = Date.now()): string => new Date(now - LIMITS[kind][1] * 60_000).toISOString();

/** Robots fill in the hidden "website" box, or send the form faster than anyone can type. */
export function looksLikeBot(f: FormData, now = Date.now()): boolean {
  const at = Number(f.get("at"));
  return !!String(f.get("website") ?? "") || (at > 0 && now - at < 2_000);
}
