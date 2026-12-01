import { featuredIn } from "@/lib/magazine";

/** "As seen in Slow Miles": hosts featured in a published issue. */
export async function AsSeenIn({ hostId }: { hostId: string }) {
  const f = await featuredIn(hostId);
  if (!f) return null;
  return (
    <a className="as-seen" href={`/magazine/${f.slug}`} title={`Featured in Issue ${f.number}, ${f.title}`}>
      <span className="dot" aria-hidden="true">S</span>As seen in <em>Slow Miles</em>
    </a>
  );
}
