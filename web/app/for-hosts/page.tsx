import { AskEmily } from "@/components/AskEmily";
import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { JsonLdRaw } from "@/components/JsonLd";
import { readContent } from "@/lib/content";
import { getViewer } from "@/lib/auth";
import { signIn, signUp, signInWithGoogle } from "@/app/actions/auth";
import { COUNTRIES } from "@/lib/countries";
import { safePath } from "@/lib/safe-next.ts";
import { heard } from "@/lib/say.ts";
import { BotTrap } from "@/components/BotTrap";

const c = readContent("for-hosts")!;

export const metadata: Metadata = { title: c.title, description: c.description, alternates: { canonical: "/for-hosts" } };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

/** Public host page: host sign-in at the top, everything about becoming a host below.
 *  The information comes from ../src/for-hosts.html; the sign-in box is real here. */
export default async function ForHosts({ searchParams }: Props) {
  const sp = await searchParams;
  const v = await getViewer();
  const up = sp.mode === "up";
  const next = safePath(sp.next, "/host");
  // The page HTML is split around the sign-in panel: before it, the facts beside it, and the rest.
  const top = c.html.indexOf('<div class="wrap host-top">');
  const panelEnd = c.html.indexOf("</section>", c.html.indexOf("<!--/host-auth-->")) + "</section>".length;
  const factsEnd = c.html.indexOf("\n</div>", panelEnd);
  const before = c.html.slice(0, top);
  const facts = c.html.slice(panelEnd, factsEnd);
  const after = c.html.slice(factsEnd + "\n</div>".length);
  const tab = (m: "in" | "up", label: string) => (
    <a role="tab" aria-selected={(m === "up") === up} href={`/for-hosts?mode=${m}${sp.next ? `&next=${encodeURIComponent(sp.next)}` : ""}#sign-in`}>{label}</a>
  );
  return (
    <Shell nav="for-hosts">
      <JsonLdRaw json={c.jsonld ?? ""} />
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: before }} />
      <div className="wrap host-top">
      <section className="panel host-auth" id="sign-in" aria-labelledby="hostSignInTitle">
      {v ? (
        <>
          <h2 id="hostSignInTitle">{v.host ? `Welcome back, ${v.profile.first_name ?? v.host.name}` : "You’re signed in"}</h2>
          <p className="muted" style={{ margin: "0 0 18px" }}>Signed in as {v.email}.</p>
          {v.host
            ? <a className="btn btn-primary btn-lg" href="/host">Go to my host dashboard</a>
            : <><a className="btn btn-primary btn-lg" href="/host/apply">Create my host account</a><p className="small muted mt-1">It takes about two minutes. Then follow the steps below.</p></>}
          <a className="btn btn-outline btn-lg mt-1" href="/auth/signout">Sign out</a>
        </>
      ) : (
        <>
          <h2 id="hostSignInTitle">{up ? "Create a host account" : "Host sign in"}</h2>
          <div className="seg" role="tablist">{tab("in", "Host sign in")}{tab("up", "New host")}</div>
          {sp.error && <p className="notice error">{heard(sp.error)}</p>}
          {sp.check && <p className="notice">Check your inbox: we’ve sent a link to confirm your email.</p>}
          <form action={signInWithGoogle}><input type="hidden" name="next" value={up ? "/host/apply" : next} /><button type="submit" className="btn btn-outline btn-lg" style={{ width: "100%" }}>Continue with Google</button></form>
          <div className="or">or with email</div>
          <form action={up ? signUp : signIn} className="stack">
            <input type="hidden" name="next" value={up ? "/host/apply" : safePath(sp.next, "")} />
            <input type="hidden" name="from" value="for-hosts" />
            {up && <BotTrap />}
            {up && (
              <div className="form-grid">
                <div className="fld"><label htmlFor="hFn">First name</label><input id="hFn" name="first_name" autoComplete="given-name" required /></div>
                <div className="fld"><label htmlFor="hLn">Last name</label><input id="hLn" name="last_name" autoComplete="family-name" required /></div>
                <div className="fld full"><label htmlFor="hCt">Country you live in</label><select id="hCt" name="country" defaultValue="GB">{COUNTRIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
              </div>
            )}
            <div className="fld"><label htmlFor="hEmail">Email</label><input id="hEmail" name="email" type="email" autoComplete="email" required /></div>
            <div className="fld"><label htmlFor="hPw">Password</label><input id="hPw" name="password" type="password" autoComplete={up ? "new-password" : "current-password"} minLength={up ? 10 : undefined} required />
              {up ? <span className="hint">At least 10 characters.</span> : <span className="hint"><a href="/signin?mode=forgot" style={{ textDecoration: "underline" }}>Forgot your password?</a></span>}</div>
            <button className="btn btn-primary btn-lg" type="submit">{up ? "Create account and continue" : "Sign in to my host dashboard"}</button>
          </form>
          {!up && <a className="btn btn-outline btn-lg mt-1" href="/for-hosts?mode=up#sign-in">New host? Create a host account</a>}
        </>
      )}
      </section>
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: facts }} />
      </div>
      <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: after }} />
      <AskEmily band title="Questions about hosting? Ask Emily" lede="Ask about the checks, insurance, commission, payouts, the free courses or how to list your first retreat."
        suggestions={["What insurance do I need?", "How much commission do you take?", "When do I get paid?", "What are the free courses?"]}
        placeholder="Ask Emily about hosting with us…" />
    </Shell>
  );
}
