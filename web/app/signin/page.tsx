import { AskEmily } from "@/components/AskEmily";
import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { signIn, signUp, signInWithGoogle, sendReset, demoSignIn } from "@/app/actions/auth";
import { env } from "@/lib/env";
import { demoRoles } from "@/lib/demo.ts";
import { COUNTRIES } from "@/lib/countries";
import { heard } from "@/lib/say.ts";
import { BotTrap } from "@/components/BotTrap";

export const metadata: Metadata = { title: "Sign in or create an account | FindYogaRetreats", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | undefined>> };

export default async function SignIn({ searchParams }: Props) {
  const sp = await searchParams;
  const mode = sp.mode ?? "in";
  const next = sp.next ?? "/account";
  const tab = (m: string, label: string) => (
    <a role="tab" aria-selected={mode === m} href={`/signin?mode=${m}&next=${encodeURIComponent(next)}`} className="seg-link">{label}</a>
  );
  return (
    <Shell footer={false}>
      <main className="auth">
        <div className="auth-img">
          <img src="https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1400&q=70" alt="Person meditating at sunrise" />
        </div>
        <div className="auth-form">
          <div className="auth-box">
            {mode === "check" ? (
              <><h1>Check your inbox</h1><p className="muted">We’ve sent you a link to confirm your email. Open it on this device to finish signing up.</p></>
            ) : mode === "reset-sent" ? (
              <><h1>Check your inbox</h1><p className="muted">If there’s an account for that email, we’ve sent a link to choose a new password.</p><a className="btn btn-outline mt-2" href="/signin">Back to sign in</a></>
            ) : mode === "forgot" ? (
              <>
                <h1>Forgot your password?</h1>
                <p className="muted">We’ll email you a link to choose a new one.</p>
                <form action={sendReset} className="stack mt-2">
                  <div className="fld"><label htmlFor="em">Email</label><input id="em" name="email" type="email" autoComplete="email" required /></div>
                  <button className="btn btn-primary" type="submit">Send reset link</button>
                </form>
                <p className="small mt-2"><a href="/signin" style={{ textDecoration: "underline" }}>Back to sign in</a></p>
              </>
            ) : (
              <>
                <h1>{mode === "up" ? "Create your account" : "Welcome back"}</h1>
                <p className="muted" style={{ margin: 0 }}>{mode === "up" ? "Book retreats, message hosts and keep your trips in one place." : "Sign in to see your trips, messages and bookings."}</p>
                <div className="seg three" role="tablist">{tab("in", "Sign in")}{tab("up", "Create account")}<a role="tab" aria-selected={false} href="/for-hosts#sign-in">Hosts</a></div>
                {sp.error && <p className="notice error">{heard(sp.error)}</p>}
                <form action={signInWithGoogle}><input type="hidden" name="next" value={sp.next ?? ""} /><button type="submit" className="btn btn-outline social-btn" style={{ width: "100%" }}>Continue with Google</button></form>
                <div className="or">or with email</div>
                <form action={mode === "up" ? signUp : signIn} className="stack">
                  {/* No ?next= given: sign-in sends each person to their own area (admin, host or guest). */}
                  <input type="hidden" name="next" value={mode === "up" ? next : sp.next ?? ""} />
                  {mode === "up" && <>
                    <BotTrap />
                    <div className="form-grid">
                      <div className="fld"><label htmlFor="fn">First name</label><input id="fn" name="first_name" autoComplete="given-name" required /></div>
                      <div className="fld"><label htmlFor="ln">Last name</label><input id="ln" name="last_name" autoComplete="family-name" required /></div>
                      <div className="fld"><label htmlFor="ct">Country you live in</label><select id="ct" name="country" defaultValue="GB">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></div>
                      <div className="fld"><label htmlFor="lg">Language</label><select id="lg" name="language" defaultValue="en"><option value="en">English</option><option value="de">Deutsch</option><option value="es">Español</option><option value="fr">Français</option></select></div>
                    </div>
                    <span className="hint">Hosts see your first name and country when you book.</span>
                  </>}
                  <div className="fld"><label htmlFor="em">Email</label><input id="em" name="email" type="email" autoComplete="email" required /></div>
                  <div className="fld"><label htmlFor="pw">Password</label><input id="pw" name="password" type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} minLength={mode === "up" ? 10 : undefined} required />
                    {mode === "up" ? <span className="hint">At least 10 characters.</span> : <span className="hint"><a href="/signin?mode=forgot" style={{ textDecoration: "underline" }}>Forgot your password?</a></span>}</div>
                  <button className="btn btn-primary" type="submit">{mode === "up" ? "Create account" : "Sign in"}</button>
                </form>
                {env.demoLogins && (
                  <div className="panel demo-box mt-2">
                    <b>Try the demo</b>
                    <p className="small muted" style={{ margin: "4px 0 10px" }}>Sign in as one of the demo accounts. Demo data only, payments are simulated.</p>
                    <div className="row">{demoRoles(env.demoLogins, env.demoStaff).map((r) => (
                      <form key={r} action={demoSignIn}><input type="hidden" name="role" value={r} /><button className="btn btn-outline btn-sm" type="submit">{r.charAt(0).toUpperCase() + r.slice(1)}</button></form>
                    ))}</div>
                  </div>
                )}
                <div className="host-cta"><Icon name="home" /><div><b>Are you a retreat host?</b><small>Sign in to your host dashboard, or find out how to become a host.</small></div><a className="btn btn-sm" href="/for-hosts#sign-in">Host sign in</a></div>
                <p className="small muted mt-2">By continuing you agree to our <a href="/legal#terms" style={{ textDecoration: "underline" }}>terms</a> and <a href="/legal#privacy" style={{ textDecoration: "underline" }}>privacy policy</a>.</p>
              </>
            )}
          </div>
        </div>
      </main>
      <AskEmily title="Stuck? Ask Emily" lede="Questions about signing in, your password, your account or becoming a host? Emily can help."
        suggestions={["I forgot my password", "How do I sign in as a host?", "Do I need an account to book?", "How do I delete my account?"]}
        placeholder="Ask Emily about signing in or your account…" />
    </Shell>
  );
}
