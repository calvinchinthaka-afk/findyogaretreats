/** At most `most` goes in `ms` milliseconds for each key. Kept in this server's memory: a first brake, not the only one. */
export function throttle(most: number, ms: number): (key: string, now?: number) => boolean {
  const goes = new Map<string, number[]>();
  return (key, now = Date.now()) => {
    const recent = (goes.get(key) ?? []).filter((t) => now - t < ms);
    if (recent.length >= most) return false;
    if (goes.size > 5000) for (const [k, t] of goes) if (now - t[t.length - 1] >= ms) goes.delete(k);
    goes.set(key, [...recent, now]);
    return true;
  };
}
