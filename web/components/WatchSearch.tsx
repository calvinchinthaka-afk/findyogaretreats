import { getViewer } from "@/lib/auth";
import { Icon } from "./Icon";
import { watchSearch } from "@/app/actions/searches";
import { alertsReady, inWords, mySearches } from "@/lib/search-alerts";
import { KEYS, MOST_SEARCHES, type SavedQuery } from "@/lib/saved-search.ts";

const same = (a: SavedQuery, b: SavedQuery) => KEYS.every((k) => (a[k] ?? "") === (b[k] ?? ""));

/** "Email me when a new retreat matches", under a search with at least one box filled in. */
export async function WatchSearch({ query, said }: { query: SavedQuery | null; said?: string }) {
  if (!query || !(await alertsReady())) return null;
  const v = await getViewer(), on = v && (await mySearches(v.id)).some((s) => same(s.query, query));
  return (
    <div className="watch-search" id="watch">
      {said === "full" && <p className="notice error" role="alert">You’re watching {MOST_SEARCHES} searches already. <a href="/wishlist#searches">Remove one</a>, then try again.</p>}
      {said === "error" && <p className="notice error" role="alert">That didn’t work. Please try again.</p>}
      {on ? <p className="small" role="status"><Icon name="check" /> We’ll email you when a new retreat matches: {inWords(query)}. <a href="/wishlist#searches">See your searches</a></p> : (
        <form action={watchSearch}>
          {KEYS.map((k) => query[k] && <input key={k} type="hidden" name={k} value={query[k]} />)}
          <button className="btn btn-outline btn-sm" type="submit"><Icon name="mail" /> Email me when a new retreat matches</button>
          {!v && <small className="muted">You’ll need an account, so we know where to send it.</small>}
        </form>
      )}
    </div>
  );
}
