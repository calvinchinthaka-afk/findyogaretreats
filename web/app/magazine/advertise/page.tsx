import type { Metadata } from "next";
import { Shell } from "@/components/Shell";
import { Icon } from "@/components/Icon";
import { JsonLd, breadcrumb, webPage } from "@/components/JsonLd";
import { sendAdEnquiry } from "@/app/actions/magazine";
import { publishedIssues } from "@/lib/magazine";

export const metadata: Metadata = {
  title: "Advertise in Slow Miles, our yoga retreat magazine",
  description: "Reach people planning yoga retreats. Full-page, half-page and cover adverts in our quarterly magazine, read online and downloaded as a PDF.",
  alternates: { canonical: "/magazine/advertise" },
};

export default async function Advertise({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = (await publishedIssues())[0];
  return (
    <Shell nav="magazine">
      <JsonLd data={[breadcrumb("/magazine/advertise", [["Magazine", "/magazine"], ["Advertise", "/magazine/advertise"]]),
        webPage("/magazine/advertise", { name: "Advertise in Slow Miles", description: "Adverts in our quarterly yoga retreat magazine." })]} />
      <main>
        <section className="page-hero">
          <div className="wrap">
            <p className="eyebrow">Advertise with us</p>
            <h1>Advertise in Slow Miles</h1>
            <p className="lede">Slow Miles, our quarterly magazine, reaches people who are planning a yoga retreat: readers online, and subscribers who download every issue as a PDF.</p>
            <div className="row mt-2"><a className="btn btn-primary" href="#enquire">Ask about advertising</a><a className="btn btn-outline" href="/magazine">See the latest issue</a></div>
          </div>
        </section>

        <section>
          <div className="wrap">
            <h2>Where your advert goes</h2>
            <div className="grid-4 mt-1">
              <div className="panel"><h3>Full page</h3><p className="muted" style={{ margin: 0 }}>A whole magazine page: photo, headline, short text and a link.</p></div>
              <div className="panel"><h3>Half page</h3><p className="muted" style={{ margin: 0 }}>Half a page beside our own stories.</p></div>
              <div className="panel"><h3>Inside cover</h3><p className="muted" style={{ margin: 0 }}>The first page readers see after the cover.</p></div>
              <div className="panel"><h3>Back cover</h3><p className="muted" style={{ margin: 0 }}>The most-seen page, online and in the PDF.</p></div>
            </div>
            <p className="small muted mt-1">Ask for our media pack for current rates, readership and deadlines.</p>
          </div>
        </section>

        <section className="band">
          <div className="wrap grid-2" style={{ gap: 48, alignItems: "start" }}>
            <div>
              <h2>Our rules for adverts</h2>
              <ul className="cred-list mt-1">
                <li><Icon name="check" /><span>Every advert is labelled <b>“Advertisement”</b>, and paid features are labelled as sponsored. We follow the UK advertising codes.</span></li>
                <li><Icon name="check" /><span>Brands that fit our readers: yoga and wellbeing products, travel, insurance, training, and responsible tourism.</span></li>
                <li><Icon name="check" /><span>No medical or “healing” claims, nothing misleading, and no offers to book retreats outside FindYogaRetreats.</span></li>
                <li><Icon name="check" /><span>Retreat hosts can advertise too, linking to their FindYogaRetreats page.</span></li>
                <li><Icon name="check" /><span>Our editorial isn’t for sale: hosts are featured in stories because guests love them, never because they paid.</span></li>
              </ul>
            </div>
            <form action={sendAdEnquiry} className="panel stack" id="enquire">
              <h2>Ask about advertising</h2>
              {sp.sent && <p className="notice"><b>Thank you.</b> We’ll send our media pack and rates within two working days.</p>}
              {sp.error && <p className="notice error">{sp.error === "busy" ? "We’ve had a few messages from that email in the last hour. We’ll reply to those first." : "Please fill in your company name and a valid email."}</p>}
              <div className="form-grid">
                <div className="fld"><label htmlFor="adCo">Company or brand</label><input id="adCo" name="advertiser" required /></div>
                <div className="fld"><label htmlFor="adName">Your name</label><input id="adName" name="contact_name" autoComplete="name" /></div>
                <div className="fld"><label htmlFor="adEmail">Email</label><input id="adEmail" name="contact_email" type="email" autoComplete="email" required /></div>
                <div className="fld"><label htmlFor="adWeb">Website</label><input id="adWeb" name="website" placeholder="https://" /></div>
                <div className="fld"><label htmlFor="adSize">Advert size</label><select id="adSize" name="size" defaultValue="full"><option value="full">Full page</option><option value="half">Half page</option><option value="inside_cover">Inside cover</option><option value="back_cover">Back cover</option></select></div>
                <div className="fld"><label htmlFor="adIssue">Which issue?</label><input id="adIssue" name="wanted_issue" placeholder={next ? `After issue ${next.number}` : "Next issue"} /></div>
                <div className="fld full"><label htmlFor="adMsg">Anything else?</label><textarea id="adMsg" name="message" placeholder="What you’d like to promote, budget, dates…" /></div>
                <div style={{ position: "absolute", left: "-9999px" }} aria-hidden="true"><label htmlFor="adHp">Leave empty</label><input id="adHp" name="website_hp" tabIndex={-1} autoComplete="off" /></div>
              </div>
              <button className="btn btn-primary" type="submit">Send enquiry</button>
            </form>
          </div>
        </section>
      </main>
    </Shell>
  );
}
