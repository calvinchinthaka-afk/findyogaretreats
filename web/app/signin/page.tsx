import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { signIn, signUp, signInWithGoogle, sendReset } from "@/app/actions/auth";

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
                <div className="seg" role="tablist">{tab("in", "Sign in")}{tab("up", "Create account")}</div>
                {sp.error && <p className="notice error">{sp.error}</p>}
                <form action={signInWithGoogle}><input type="hidden" name="next" value={next} /><button type="submit" className="btn btn-outline social-btn" style={{ width: "100%" }}>Continue with Google</button></form>
                <div className="or">or with email</div>
                <form action={mode === "up" ? signUp : signIn} className="stack">
                  <input type="hidden" name="next" value={next} />
                  {mode === "up" && <div className="fld"><label htmlFor="nm">Full name</label><input id="nm" name="name" autoComplete="name" required /></div>}
                  <div className="fld"><label htmlFor="em">Email</label><input id="em" name="email" type="email" autoComplete="email" required /></div>
                  <div className="fld"><label htmlFor="pw">Password</label><input id="pw" name="password" type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} minLength={mode === "up" ? 10 : undefined} required />
                    {mode === "up" ? <span className="hint">At least 10 characters.</span> : <span className="hint"><a href="/signin?mode=forgot" style={{ textDecoration: "underline" }}>Forgot your password?</a></span>}</div>
                  <button className="btn btn-primary" type="submit">{mode === "up" ? "Create account" : "Sign in"}</button>
                </form>
                <p className="small muted mt-2">By continuing you agree to our <a href="/legal#terms" style={{ textDecoration: "underline" }}>terms</a> and <a href="/legal#privacy" style={{ textDecoration: "underline" }}>privacy policy</a>. Hosts sign in here too.</p>
              </>
            )}
          </div>
        </div>
      </main>
    </Shell>
  );
}
