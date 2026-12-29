/** Page address values, one of each: "?q=a&q=b" arrives as a list, which pages don't expect. */
export const single = (sp: Record<string, string | string[] | undefined>): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
