export const PRODUCTS: Record<string, { label: string; price: number; sizes: string[] }> = {
  tote: { label: "Organic cotton tote bag", price: 2200, sizes: [] },
  tshirt: { label: "Organic yoga T-shirt", price: 3200, sizes: ["XS", "S", "M", "L", "XL"] },
  hoodie: { label: "Hoodie", price: 5200, sizes: ["XS", "S", "M", "L", "XL"] },
  bottle: { label: "Steel water bottle", price: 2800, sizes: [] },
};

export const PALETTES = [
  { colour: "#f3ede2", ink: "#23402f" }, { colour: "#23402f", ink: "#f3ede2" }, { colour: "#e7d7c9", ink: "#8a3f1f" }, { colour: "#dfe8ea", ink: "#1f3b4d" },
];

export interface MerchDesign { line1: string; line2: string; colour: string; ink: string }

/** Design text comes only from the host's name, retreat and place: never contact details or handles. */
export function designsFor(host: string, retreat: string | null, place: string | null): Record<string, MerchDesign> {
  const p = PALETTES;
  const line2 = [retreat?.split(":")[0]?.trim(), place].filter(Boolean).join(" · ").slice(0, 48);
  return {
    tote: { line1: host, line2, ...p[0] }, tshirt: { line1: "Breathe. Stretch. Repeat.", line2: host, ...p[1] },
    hoodie: { line1: host, line2: place ?? "Yoga retreat", ...p[2] }, bottle: { line1: host, line2: "Stay hydrated", ...p[3] },
  };
}
