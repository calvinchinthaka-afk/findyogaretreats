import { Shell } from "@/components/Shell";
import { SideNav } from "@/components/SideNav";
import { RetreatCard } from "@/components/RetreatCard";
import { TeacherCard } from "@/components/TeacherCard";
import { ArticleCard } from "@/components/ArticleCard";
import { ShareButton } from "@/components/ShareButton";
import { Icon } from "@/components/Icon";
import { photo, THUMB } from "@/lib/photo.ts";
import { getViewer } from "@/lib/auth";
import { admin } from "@/lib/supabase/server";
import { savedItems } from "@/lib/saves";
import { loadSaved } from "@/lib/saved-things";
import { shareList, stopSharing } from "@/app/actions/lists";
import { inWords, mySearches } from "@/lib/search-alerts";
import { searchHref } from "@/lib/saved-search.ts";
import { stopWatching } from "@/app/actions/searches";

export const metadata = { title: "Your Wishlist | FindYogaRetreats", robots: { index: false } };

type Followed = { host: { id: string; name: string; slug: string; location: string | null; photo_url: string | null; verification_status: string; is_sample: boolean } };

export default async function Wishlist({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [sp, v, ids] = await Promise.all([searchParams, getViewer(), savedItems()]);
  const db = admin();
  const [{ retreats, teachers, articles, gone }, { data: follows }, { data: list }, searches] = await Promise.all([
    loadSaved(ids),
    v ? db.from("host_follows").select("host:hosts(id, name, slug, location, photo_url, verification_status, is_sample)").eq("user_id", v.id).order("created_at", { ascending: false }) : { data: [] },
    v ? db.from("shared_lists").select("token, name").eq("user_id", v.id).maybeSingle<{ token: string; name: string }>() : { data: null },
    v ? mySearches(v.id) : [],
  ]);
  const hosts = ((follows ?? []) as unknown as Followed[]).map((x) => x.host).filter((h) => h && (h.verification_status === "verified" || h.is_sample));
  const any = retreats.length + teachers.length + articles.length + gone.length > 0;
  const body = (
    <main>
      <div className="pane-head"><h1>Your wishlist</h1>
        {retreats.length > 1 && <a className="btn btn-outline btn-sm" href={`/compare?ids=${retreats.slice(0, 3).map((r) => r.id).join(",")}`}><Icon name="compare" /> Compare{retreats.length > 3 ? " the first 3" : ""}</a>}</div>
      {!v && any && <p className="notice">Saved on this device only. <a href="/signin?next=/wishlist">Sign in or create an account</a> to keep your list, see it on your other devices and share it.</p>}
      {!any && hosts.length === 0 && searches.length === 0 && <div className="empty"><div className="ico-circle"><Icon name="heart" /></div><h2>Nothing saved yet</h2><p>Tap the heart on any retreat, teacher or guide to keep it here. You don’t need an account.</p><div className="row" style={{ justifyContent: "center" }}><a className="btn btn-dark" href="/search">Find a retreat</a><a className="btn btn-outline" href="/teachers">Find a teacher</a></div></div>}
      {(retreats.length > 0 || gone.length > 0) && <section className="saved-group" aria-labelledby="savedRetreats"><h2 id="savedRetreats">Retreats</h2>
        {retreats.length > 0 && <div className="cards">{retreats.map((r) => <RetreatCard key={r.id} r={r} />)}</div>}
        {gone.length > 0 && <div className="panel mt-2"><h3>Not available right now</h3><p className="small muted">These have been taken off the site for now, or for good. We keep them here in case they come back.</p>
          <ul className="gone-list">{gone.map((g) => <li key={g.id}><span>{g.title}</span><form action="/api/wishlist" method="post"><input type="hidden" name="id" value={g.id} /><input type="hidden" name="want" value="0" /><input type="hidden" name="back" value="/wishlist" /><button className="link-btn small" aria-label={`Remove ${g.title}`}>Remove</button></form></li>)}</ul></div>}
      </section>}
      {teachers.length > 0 && <section className="saved-group" aria-labelledby="savedTeachers"><h2 id="savedTeachers">Teachers</h2><div className="teacher-grid">{teachers.map((t) => <TeacherCard key={t.id} t={t} />)}</div></section>}
      {articles.length > 0 && <section className="saved-group" aria-labelledby="savedReads"><h2 id="savedReads">Guides and stories</h2><div className="cards">{articles.map((a) => <ArticleCard key={a.id} a={a} />)}</div></section>}
      {hosts.length > 0 && <section className="saved-group" aria-labelledby="savedHosts"><h2 id="savedHosts">Hosts you follow</h2><p className="small muted">We email you when they add new dates.</p>
        <div className="panel" style={{ padding: 0 }}>{hosts.map((h) => (
          <div key={h.id} className="thread follow-row"><a href={`/hosts/${h.slug}`}>{h.photo_url ? <img className="av" {...photo(h.photo_url, THUMB)} alt="" /> : <span className="av" style={{ background: "var(--forest-2)" }}>{h.name.charAt(0)}</span>}<span><strong>{h.name}</strong><small>{h.location}</small></span></a>
            <form action="/api/follow" method="post"><input type="hidden" name="host_id" value={h.id} /><input type="hidden" name="want" value="0" /><input type="hidden" name="back" value="/wishlist" /><button className="btn btn-outline btn-sm" aria-label={`Stop following ${h.name}`}>Unfollow</button></form></div>))}</div></section>}
      {(searches.length > 0 || sp.watch === "off") && <section className="saved-group" id="searches" aria-labelledby="savedSearches"><h2 id="savedSearches">Searches we’re watching</h2>
        {sp.watch === "off" && <p className="notice" role="status">We’ve stopped watching that search.</p>}
        {searches.length > 0 && <><p className="small muted">We look once a day and email you when a new retreat matches.</p>
          <div className="panel" style={{ padding: 0 }}>{searches.map((s) => (
            <div key={s.id} className="thread follow-row"><a href={searchHref(s.query)}><span><strong>{inWords(s.query)}</strong></span></a>
              <form action={stopWatching}><input type="hidden" name="id" value={s.id} /><button className="btn btn-outline btn-sm" aria-label={`Stop watching ${inWords(s.query)}`}>Stop</button></form></div>))}</div></>}
      </section>}
      {v && (retreats.length + teachers.length + articles.length > 0 || list) && (
        <section className="panel saved-group stack" id="share">
          <h2 style={{ margin: 0 }}>Share your list</h2>
          <p className="muted" style={{ margin: 0 }}>Planning with friends? Make a link to your saved retreats, teachers and guides. Anyone with the link can see them, but not your name, your bookings or the hosts you follow.</p>
          {sp.error === "name" && <p className="notice error" style={{ margin: 0 }}>Please choose a name without contact details or links.</p>}
          {sp.error === "share" && <p className="notice error" style={{ margin: 0 }}>That didn’t work. Please try again.</p>}
          {sp.shared === "0" && <p className="notice" style={{ margin: 0 }} role="status">Your list is private again. The old link no longer works.</p>}
          <form action={shareList} className="row list-form"><div className="fld"><label htmlFor="listName">Name on your list</label><input id="listName" name="name" maxLength={60} defaultValue={list?.name ?? ""} placeholder="Our autumn retreat" /></div><button className={`btn ${list ? "btn-outline" : "btn-dark"}`}>{list ? "Change the name" : "Make a link"}</button></form>
          {list && <div className="row"><ShareButton url={`/lists/${list.token}`} title={list.name} className="btn btn-dark" label="Share the link" icon /><a className="btn btn-outline" href={`/lists/${list.token}`}>See what they’ll see</a><form action={stopSharing}><button className="link-btn small">Turn the link off</button></form></div>}
        </section>
      )}
    </main>
  );
  return <Shell>{v ? <div className="wrap side-layout saved-page"><SideNav viewer={v} current="/wishlist" area="account" />{body}</div> : <div className="wrap app-page">{body}</div>}</Shell>;
}
