import { Shell } from "@/components/Shell";
import { JsonLd, SITE, breadcrumb, webPage, itemList } from "@/components/JsonLd";
import { Icon } from "@/components/Icon";
import { getViewer } from "@/lib/auth";
import { sendContact } from "@/app/actions/contact";

export const metadata = { title: "Contact Us: Talk to a Real Person | FindYogaRetreats", description: "Ask us about choosing a yoga retreat, changing a booking or listing your own. Send a message and a real person will reply within one working day.", alternates: { canonical: "/contact" } };

export default async function Contact({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const v = await getViewer();
  return (
    <Shell>
      <JsonLd data={[breadcrumb("/contact", [["Contact", "/contact"]]), webPage("/contact", { type: "ContactPage", name: "Contact FindYogaRetreats", description: "Talk to a real person about choosing or booking a yoga retreat." })]} />
      <main>
        <section className="page-hero"><div className="wrap">
          <p className="eyebrow">Contact</p>
          <h1>Contact FindYogaRetreats</h1>
          <p className="lede">Ask us anything, from “which one should I choose?” to “I need to change my booking”. We reply within one working day.</p>
        </div></section>
        <section className="band" style={{ paddingTop: 40 }}>
          <div className="wrap grid-2" style={{ gap: 48, alignItems: "start" }}>
            <form className="panel" id="contactForm" action={sendContact}>
              <h2>Send us a message</h2>
              {sp.sent && <p className="notice"><b>Thank you!</b> We’ve emailed you a copy and will reply within one working day.</p>}
              {sp.error && <p className="notice error">{sp.error === "save" ? "Sorry, your message didn’t send. Please wait a little and try again." : "Please fill in your name, a valid email and a message."}</p>}
              <div className="form-grid">
                <div className="fld"><label htmlFor="cName">Your name</label><input id="cName" name="name" autoComplete="name" required defaultValue={[v?.profile.first_name, v?.profile.last_name].filter(Boolean).join(" ")} /></div>
                <div className="fld"><label htmlFor="cEmail">Email</label><input id="cEmail" name="email" type="email" autoComplete="email" required defaultValue={v?.email ?? ""} /></div>
                <div className="fld full"><span className="lbl">What’s it about?</span>
                  <div className="radio-cards">
                    <label className="radio-card"><input type="radio" name="topic" value="choosing" defaultChecked={sp.topic !== "partnership"} /><b>Choosing</b><small>Help me pick</small></label>
                    <label className="radio-card"><input type="radio" name="topic" value="booking" /><b>My booking</b><small>Change or cancel</small></label>
                    <label className="radio-card"><input type="radio" name="topic" value="hosting" /><b>Hosting</b><small>List a retreat</small></label>
                    <label className="radio-card"><input type="radio" name="topic" value="partnership" defaultChecked={sp.topic === "partnership"} /><b>Working together</b><small>Partner or collaborate</small></label>
                  </div>
                </div>
                <div className="fld"><label htmlFor="cRef">Booking reference <span className="muted">(optional)</span></label><input id="cRef" name="ref" placeholder="FYR-…" /></div>
                <div className="fld"><label htmlFor="cWhen">When are you hoping to go?</label><input id="cWhen" name="when" placeholder="e.g. March, flexible" /></div>
                <div className="fld full"><label htmlFor="cMsg">Message</label><textarea id="cMsg" name="message" required minLength={5} /></div>
                <div style={{ position: "absolute", left: "-9999px" }} aria-hidden="true"><label htmlFor="cWeb">Leave empty</label><input id="cWeb" name="website" tabIndex={-1} autoComplete="off" /></div>
              </div>
              <button className="btn btn-primary mt-2" type="submit">Send message</button>
            </form>
            <div>
              <h2 style={{ fontSize: 28 }}>Before you write</h2>
              <ul className="cred-list mt-1">
                <li><Icon name="arrow" /><a href="/help#cancel" style={{ textDecoration: "underline" }}>How do I cancel or change dates?</a></li>
                <li><Icon name="arrow" /><a href="/help#payments" style={{ textDecoration: "underline" }}>How do deposits and payments work?</a></li>
                <li><Icon name="arrow" /><a href="/account" style={{ textDecoration: "underline" }}>See or cancel my booking</a></li>
                <li><Icon name="arrow" /><a href="/host/apply" style={{ textDecoration: "underline" }}>How do I list my retreat?</a></li>
              </ul>
            </div>
          </div>
        </section>
      </main>
    </Shell>
  );
}
