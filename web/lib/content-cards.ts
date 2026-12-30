import { photo, CARD } from "./photo.ts";
import { fromPrice, searchRetreats, type SearchFilters } from "./retreats";
import { money, POLICY_LABEL } from "./format";
import { policySummary } from "./policy.ts";
import { savedItems } from "./saves";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const icon = (n: string) => `<svg class="icon"><use href="#i-${n}"/></svg>`;

/** Which real retreats go in the card slot of each content page. */
const FOR_PAGE: Record<string, [SearchFilters, number]> = { destination: [{ q: "Bali" }, 6], "teacher-training": [{ type: "teacher_training" }, 12] };

export async function liveCards(page: string): Promise<string | null> {
  const want = FOR_PAGE[page];
  if (!want) return null;
  const list = await searchRetreats(...want);
  if (!list.length) return `<p class="muted">Nothing listed here yet. <a href="/search" style="text-decoration:underline">See all retreats</a>.</p>`;
  const saved = new Set((await savedItems()).retreat);
  return list.map((r) => {
    const on = saved.has(r.id);
    const price = fromPrice(r), hours = r.title.match(/(\d{3})[- ]hour/i)?.[1];
    const tags = [hours, r.level === "beginner" || r.types.includes("beginner") ? "beginner" : "", r.room_options.some((o) => (o.sleeps ?? 1) === 1) ? "solo" : ""].filter(Boolean).join(" ");
    const pic = (u: string) => { const p = photo(u, CARD); return `src="${esc(p.src ?? "")}"${p.srcSet ? ` srcset="${esc(p.srcSet)}" sizes="${p.sizes}"` : ""}`; };
    return `<article class="card" data-id="${esc(r.id)}" data-tags="${tags}" data-price="${price ? price / 100 : 99999}"><div class="card-media"><img loading="lazy" ${pic(r.images[0])} alt="${esc(r.title)}"><form action="/api/wishlist" method="post" class="save-form heart-form" data-save="retreat:${esc(r.id)}" data-name="${esc(r.title)}"><input type="hidden" name="kind" value="retreat"><input type="hidden" name="id" value="${esc(r.id)}"><input type="hidden" name="want" value="${on ? 0 : 1}"><button type="submit" class="heart" aria-pressed="${on}" aria-label="Save ${esc(r.title)}">${icon("heart")}</button></form></div><div class="card-body">
<div class="card-meta"><span class="loc">${icon("pin")} ${esc([r.location, r.country].filter(Boolean).join(", "))}</span></div>
<h3><a href="/retreats/${esc(r.slug)}">${esc(r.title)}</a></h3><div class="inclusions">${r.inclusions.slice(0, 3).map((i) => `<span>${esc(i)}</span>`).join("")}</div>
<p class="policy">${icon("calendar")} ${esc(POLICY_LABEL[r.cancellation_policy])} <small>· ${esc(policySummary(r.cancellation_policy))}</small></p>
<div class="card-foot"><div class="price"><small>${r.days} days · from</small><strong>${price ? money(price) : "—"} <span>/ person</span></strong></div></div></div></article>`;
  }).join("\n");
}
