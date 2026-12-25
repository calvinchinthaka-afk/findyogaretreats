/**
 * Where to go after signing in. Only pages on this site: "//evil.com" and "/\evil.com" both leave it,
 * because browsers read a backslash as a slash.
 */
export function safePath(v: unknown, fallback = "/account"): string {
  const s = String(v ?? "");
  return /^\/(?![/\\])[^\u0000-\u001f\\]*$/.test(s) ? s : fallback;
}
