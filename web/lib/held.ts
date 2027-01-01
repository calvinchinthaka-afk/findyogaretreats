import { scanText } from "./scan.ts";

/** Why a Community post waits for a moderator: contact details in it, or written by a host we haven't marked as trusted. */
export function heldBecause(text: string, host: { trust_status: string } | null | undefined, staff: boolean, example = false): "contact" | "host" | "example" | null {
  if (scanText(text).length) return "contact";
  if (example) return "example";   // a shared account that anyone can sign in to
  return host && host.trust_status !== "trusted" && !staff ? "host" : null;
}

/**
 * Private messages. Before a booking, one with contact details is stopped and a moderator is told.
 * After a booking, guest and host need each other's numbers, so only "book around the site" wording is flagged.
 */
export function messageDecision(text: string, booked: boolean): { stop: boolean; flag: boolean } {
  const found = scanText(text);
  return booked ? { stop: false, flag: found.some((f) => f.kind === "bypass") } : { stop: found.length > 0, flag: found.length > 0 };
}
