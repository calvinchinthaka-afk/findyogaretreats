import type { MerchDesign } from "@/lib/merch";

/** Simple product mock-ups drawn as SVG, with a small FindYogaRetreats mark (co-branded). */
export function MerchPreview({ product, d }: { product: string; d: MerchDesign }) {
  const text = (y: number) => (
    <g fill={d.ink} fontFamily="Georgia, serif" textAnchor="middle">
      <text x="100" y={y} fontSize="15" fontWeight="600">{d.line1.slice(0, 26)}</text>
      <text x="100" y={y + 18} fontSize="10" fontFamily="Inter, Arial, sans-serif" letterSpacing="1">{d.line2.toUpperCase().slice(0, 40)}</text>
      <text x="100" y={y + 40} fontSize="7" fontFamily="Inter, Arial, sans-serif" opacity=".7">findyogaretreats</text>
    </g>
  );
  const shape: Record<string, React.ReactNode> = {
    tote: <><path d="M70 40 q30 -40 60 0" stroke={d.colour === "#f3ede2" ? "#bfb4a3" : d.colour} strokeWidth="6" fill="none" /><rect x="40" y="40" width="120" height="140" rx="6" fill={d.colour} stroke="#0002" />{text(110)}</>,
    tshirt: <><path d="M60 30 l-40 25 15 30 20-10 v115 h90 v-115 l20 10 15-30 -40-25 q-40 25 -80 0z" fill={d.colour} stroke="#0002" />{text(105)}</>,
    hoodie: <><path d="M55 40 l-40 30 12 110 h30 v-80 h86 v80 h30 l12-110 -40-30 q-45 -30 -90 0z" fill={d.colour} stroke="#0002" /><path d="M80 40 q20 30 40 0" fill="none" stroke="#0003" />{text(110)}</>,
    bottle: <><rect x="85" y="10" width="30" height="20" rx="4" fill="#999" /><rect x="65" y="30" width="70" height="160" rx="20" fill={d.colour} stroke="#0002" /><g transform="translate(100 110) scale(.7) translate(-100 -110)">{text(105)}</g></>,
  };
  return <svg viewBox="0 0 200 200" className="merch-svg" role="img" aria-label={`${product} design: ${d.line1}`}>{shape[product]}</svg>;
}
