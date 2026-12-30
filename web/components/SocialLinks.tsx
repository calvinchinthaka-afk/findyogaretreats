import { Icon } from "./Icon";
import { shownSocial, type Social } from "@/lib/social.ts";

/** Links to a host's or teacher's own social pages. */
export function SocialLinks({ social, name }: { social: Social | null | undefined; name: string }) {
  const list = shownSocial(social);
  if (!list.length) return null;
  return <ul className="social-links" aria-label={`${name} on social media`}>{list.map((x) => <li key={x.key}><a href={x.url} target="_blank" rel="nofollow ugc noopener noreferrer"><Icon name={x.icon} /> {x.label}<span className="visually-hidden"> (opens in a new tab)</span></a></li>)}</ul>;
}
