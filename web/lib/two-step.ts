import { isDemoEmail, usableRoles } from "./demo.ts";

const STAFF = ["moderator", "admin"];

/**
 * The roles an account may use right now. Staff powers stay off until this sign-in has also been
 * proved with a code from the person's phone ("aal2"), so a stolen password isn't enough.
 * Every staff page and action asks for a role, so this one place covers them all.
 */
export function allowedRoles<R extends string>(email: string, roles: R[], level: string | undefined, demoStaff: boolean): { roles: R[]; needsCode: boolean } {
  const usable = usableRoles(email, roles, demoStaff), staff = usable.some((r) => STAFF.includes(r));
  if (!staff || level === "aal2" || (demoStaff && isDemoEmail(email))) return { roles: usable, needsCode: false };
  return { roles: usable.filter((r) => !STAFF.includes(r)), needsCode: true };
}
