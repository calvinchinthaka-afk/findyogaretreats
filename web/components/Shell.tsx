import { getViewer, isModerator } from "@/lib/auth";
import { env } from "@/lib/env";
import { savedCount } from "@/lib/saves";
import { Icon } from "./Icon";
import { EmilyLauncher } from "./EmilyLauncher";
import { CurrencyPicker } from "./Currency";

type Nav = "search" | "destinations" | "teacher-training" | "journal" | string;

/** Page frame: preview bar, header, footer and cookie banner. Links are plain <a> on purpose:
 *  every page is a full load, so the site-wide scripts in /assets keep working. */
export async function Shell({ children, nav, hero = false, footer = true, bodyClass }: {
  children: React.ReactNode; nav?: Nav; hero?: boolean; footer?: boolean; bodyClass?: string;
}) {
  const [viewer, saved] = await Promise.all([getViewer(), savedCount()]);
  const cur = (k: string) => (k === nav ? { "aria-current": "page" as const } : {});
  const mod = isModerator(viewer) || !!viewer?.needsCode;
  const hostLink = viewer?.host ? { href: "/host", label: "Host dashboard" } : { href: "/for-hosts", label: "For hosts" };
  const firstName = viewer?.profile.first_name || "Account";

  return (
    <>
      {bodyClass && <script dangerouslySetInnerHTML={{ __html: `document.body.classList.add(${JSON.stringify(bodyClass)})` }} />}
      {env.previewMode && (
        <div className="preview-bar" role="note"><b>Preview</b><span className="pv-long"> · This is a preview of FindYogaRetreats. Some retreats, prices and reviews are examples.</span><span className="pv-short"> · Some content is example content</span></div>
      )}
      <header className={`site-header${hero ? "" : " always-solid"}`} id="header">
        <div className="wrap nav">
          <a href="/" className="logo" aria-label="Find Yoga Retreats home">
            <span className="logo-word" />
          </a>
          <nav className="nav-links" aria-label="Main">
            <a href="/search" {...cur("search")}>Find a retreat</a>
            <a href="/teachers" {...cur("teachers")}>Find a teacher</a>
            <a href="/destinations" {...cur("destinations")}>Destinations</a>
            <a href="/community" {...cur("community")}>Community</a>
            <a href="/magazine" {...cur("magazine")}>Magazine</a>
            <a href="/journal" {...cur("journal")}>Journal</a>
          </nav>
          <div className="nav-right">
            <a className="nav-pill nav-heart" href="/wishlist"><Icon name="heart" /><span className="visually-hidden">Wishlist</span><span className="count" data-saved-count hidden={!saved}>{saved}</span></a>
            {mod && <a className="nav-pill hide-sm" href="/moderate"><Icon name="shield" /> Moderate</a>}
            <a className="nav-pill nav-host hide-sm" href={hostLink.href}>{hostLink.label}</a>
            {viewer
              ? <a className="nav-pill hide-sm" href="/account"><Icon name="user" /> {firstName}</a>
              : <a className="nav-pill hide-sm" href="/signin"><Icon name="user" /> Sign in</a>}
            <button className="menu-btn" id="menuOpen" aria-expanded={false} aria-label="Open menu"><Icon name="menu" style={{ width: 26, height: 26 }} /></button>
          </div>
        </div>
      </header>

      <div className="drawer" id="drawer" role="dialog" aria-label="Menu" aria-hidden="true">
        <div className="drawer-top">
          <a href="/" className="logo" aria-label="FindYogaRetreats home"><span className="logo-word" /></a>
          <button className="menu-btn" id="menuClose" aria-label="Close menu" style={{ display: "inline-flex" }}><Icon name="x" style={{ width: 26, height: 26 }} /></button>
        </div>
        <nav aria-label="Menu">
          <a href="/search">Find a retreat</a>
          <a href="/teachers">Find a teacher</a>
          <a href="/destinations">Destinations</a>
          <a href="/teacher-training">Teacher training</a>
          <a href="/community">Community</a>
          <a href="/magazine">Magazine</a>
          <a href="/journal">Journal</a>
          <a href="/wishlist">Wishlist</a>
          {viewer ? <a href="/account">My account</a> : <a href="/signin">Sign in</a>}
          {!viewer?.host && <a href="/for-hosts#sign-in">Host sign in</a>}
          {mod && <a href="/moderate">Moderate</a>}
          {viewer && <a href="/auth/signout">Sign out</a>}
        </nav>
        <a className="btn btn-dark" href={hostLink.href}>{viewer?.host ? "Host dashboard" : "For hosts: sign in or list your retreat"}</a>
      </div>

      {children}
      <EmilyLauncher />

      {footer && (
        <footer className="site-footer">
          <div className="wrap">
            <div className="foot-grid">
              <div className="foot-brand">
                <a href="/" className="logo" aria-label="FindYogaRetreats home"><span className="logo-word main" /></a>
                <p>The honest way to find and book yoga retreats. You see the real prices and real terms before you book.</p>
              </div>
              <div><h2>Explore</h2><ul><li><a href="/search">Find a retreat</a></li><li><a href="/teachers">Find a teacher</a></li><li><a href="/destinations">All destinations</a></li><li><a href="/match">Help me choose</a></li><li><a href="/teacher-training">Teacher training</a></li><li><a href="/group-retreats">Group &amp; private retreats</a></li></ul></div>
              <div><h2>Guests</h2><ul><li><a href="/how-it-works">How it works</a></li><li><a href="/trust-and-safety">Trust and safety</a></li><li><a href="/cancellation-policies">Cancellation policies</a></li><li><a href="/gift-cards">Gift cards</a></li><li><a href="/help">Help centre</a></li><li><a href="/account">My account</a></li></ul></div>
              <div><h2>Hosts</h2><ul><li><a href="/list-your-retreat">List your retreat</a></li><li><a href="/list-your-retreat#pricing">Pricing</a></li><li><a href="/help#hosts">Host help</a></li><li><a href="/for-hosts#sign-in">Host sign in</a></li><li><a href="/for-hosts#become">Become a host</a></li><li><a href="/for-hosts#need">What you’ll need</a></li></ul></div>
              <div><h2>Company</h2><ul><li><a href="/about">About us</a></li><li><a href="/mission">Our mission</a></li><li><a href="/environmental-responsibility">Environmental responsibility</a></li><li><a href="/partnerships">Partnerships</a></li><li><a href="/partnerships#collaborations">Collaborations</a></li><li><a href="/magazine">The Magazine</a></li><li><a href="/journal">The Journal</a></li><li><a href="/community">Community</a></li><li><a href="/contact">Contact</a></li></ul></div>
      <div><h2>Policies</h2><ul><li><a href="/legal#privacy">Privacy</a></li><li><a href="/legal#cookies">Cookies</a></li><li><a href="/legal#terms">Terms</a></li><li><a href="/accessibility">Accessibility</a></li><li><a href="/reviews-policy">Reviews</a></li><li><a href="/image-and-ai-use">Images and AI</a></li><li><a href="/policies#safeguarding">Safeguarding</a></li><li><a href="/policies#modern-slavery">Modern slavery</a></li><li><a href="/policies#complaints">Complaints</a></li><li><a href="/policies">All policies</a></li></ul></div>
            </div>
            <div className="foot-bottom">
              <div className="foot-links"><span>© {new Date().getFullYear()} FindYogaRetreats.com</span>
                <a href="/report" rel="nofollow">Report a problem</a>
                <button type="button" className="link" data-cookie-settings>Cookie settings</button></div>
              <CurrencyPicker id="footCurrency" />
              <div className="pay"><span>VISA</span><span>MASTERCARD</span><span>AMEX</span><span>APPLE PAY</span><span>GOOGLE PAY</span></div>
            </div>
          </div>
        </footer>
      )}

      <div suppressHydrationWarning className="cookie-banner" id="cookieBanner" role="dialog" aria-live="polite" aria-label="Cookie choices" hidden>
        <div>
          <strong>A quick question about cookies</strong>
          <p>We use essential cookies to make the site work and keep you signed in. With your permission we’d also use Google Analytics cookies to see which pages help people most. No advertising cookies. <a href="/legal#cookies">Cookie policy</a></p>
        </div>
        <div className="cookie-actions">
          <button type="button" className="btn btn-outline btn-sm" data-consent="denied">Essential only</button>
          <button type="button" className="btn btn-dark btn-sm" data-consent="granted">Accept analytics</button>
        </div>
      </div>
    </>
  );
}
