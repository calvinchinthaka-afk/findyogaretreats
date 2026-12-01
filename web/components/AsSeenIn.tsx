import { featuredIn } from "@/lib/magazine";

/** "As seen in the FindYogaRetreats Magazine": hosts featured in a published issue. */
export async function AsSeenIn({ hostId }: { hostId: string }) {
  const f = await featuredIn(hostId);
  if (!f) return null;
  return (
    <a className="as-seen" href={`/magazine/${f.slug}`} title={`Featured in Issue ${f.number}, ${f.title}`}>
      <span className="dot" aria-hidden="true">M</span>As seen in the <em>FindYogaRetreats Magazine</em>
    </a>
  );
}
