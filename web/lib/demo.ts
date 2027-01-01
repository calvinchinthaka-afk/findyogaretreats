// Example accounts. Anyone can sign in as the example guest or host while DEMO_LOGINS is on.
// The example moderator and admin can see real people's messages, so they stay shut unless
// DEMO_STAFF_LOGINS is also on. Only ever turn that on for a copy of the site with no real data.
export const DEMO_DOMAIN = "@demo.findyogaretreats.com";
const STAFF = ["moderator", "admin"];

export const isDemoEmail = (email: string) => email.trim().toLowerCase().endsWith(DEMO_DOMAIN);

/** Which one-click example sign-ins are open. */
export const demoRoles = (logins: boolean, staff: boolean): string[] => (!logins ? [] : staff ? ["guest", "host", ...STAFF] : ["guest", "host"]);

/** The roles an account may use. This also ends moderator access for anyone still signed in as an example moderator. */
export const usableRoles = <R extends string>(email: string, roles: R[], staffOpen: boolean): R[] => (staffOpen || !isDemoEmail(email) ? roles : roles.filter((r) => !STAFF.includes(r)));

/** Example accounts stop working as soon as example sign-ins are switched off, even for someone already signed in or who set a password. */
export const exampleShut = (email: string, logins: boolean): boolean => !logins && isDemoEmail(email);

/** Anyone can sign in as an example account and read what it was sent, so real people and examples are kept apart. */
export const mixesExample = (a: string, b: string): boolean => !!a && !!b && isDemoEmail(a) !== isDemoEmail(b);
