import { createHmac, timingSafeEqual } from "node:crypto";

// Messages such as "Couldn't save" travel in the page address after a form is sent. Each one carries a
// short seal, so nobody can send out a link to our site that shows words we didn't write.
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "local";
const seal = (text: string, key: string) => createHmac("sha256", key).update(`say:${text}`).digest("base64url").slice(0, 16);

/** For the address: `?error=${say("Couldn't save.")}` */
export const say = (text: string, key = KEY): string => encodeURIComponent(`${seal(text, key)}.${text}`);

/** The message to show, or a plain one if it isn't ours. */
export function heard(sent: string | undefined, key = KEY): string {
  if (!sent) return "";
  const text = sent.slice(17), given = Buffer.from(sent.slice(0, 16)), want = Buffer.from(seal(text, key));
  return sent[16] === "." && given.length === want.length && timingSafeEqual(given, want) ? text : "Something went wrong. Please try again.";
}
