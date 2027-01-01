"use client";
export function CurrencySelect({ id, value, options }: { id: string; value: string; options: [string, string][] }) {
  return <select id={id} name="currency" defaultValue={value} onChange={(e) => e.currentTarget.form?.requestSubmit()}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
}
