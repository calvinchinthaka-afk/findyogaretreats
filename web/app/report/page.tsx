import { headers } from "next/headers";
import { Shell } from "@/components/Shell";
import { getViewer } from "@/lib/auth";
import { REPORT_KINDS, samePage } from "@/lib/report.ts";
import { sendReport } from "@/app/actions/report";

export const metadata = { title: "Report a Problem | FindYogaRetreats", description: "Tell us about a scam, fake photos, abuse or anything else that isn’t right. You don’t need an account.", alternates: { canonical: "/report" }, robots: { index: false } };
const ERR: Record<string, string> = {
  kind: "Please choose what it’s about.", what: "Please tell us what happened, in a few words.", email: "That email address doesn’t look right. You can also leave it empty.",
  busy: "We’ve had a lot of reports in the last hour. Please try again a little later.", save: "Sorry, your report didn’t send. Please try again.",
};

export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams, h = await headers(), v = await getViewer();
  // The page they came from, if it was one of ours.
  const page = samePage(sp.page ?? h.get("referer"), `https://${h.get("host") ?? "localhost"}`);
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 720 }} id="report">
        <h1>Report a problem</h1>
        <p className="muted">Tell us about anything that isn’t right: a scam, fake photos, something someone wrote, or how you were treated. You don’t need an account. We don’t tell the person you’re reporting who you are.</p>
        <p className="notice warn"><b>Is someone in danger?</b> Call the local emergency number first, then tell us.</p>
        {sp.sent ? <p className="notice" role="status"><b>Thank you.</b> Your report is with our moderators, and a real person will read it.</p> : (
          <form action={sendReport} className="panel stack">
            {sp.error && ERR[sp.error] && <p className="notice error" role="alert">{ERR[sp.error]}</p>}
            <div className="fld"><label htmlFor="rKind">What’s it about?</label><select id="rKind" name="kind" required defaultValue=""><option value="" disabled>Choose one</option>{Object.entries(REPORT_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div className="fld"><label htmlFor="rPage">Which page? <span className="muted">(optional)</span></label><input id="rPage" name="page" defaultValue={page} maxLength={400} placeholder="Paste the link, if you have it" /></div>
            <div className="fld"><label htmlFor="rWhat">What happened?</label><textarea id="rWhat" name="what" required minLength={5} maxLength={4000} /></div>
            <div className="fld"><label htmlFor="rName">Your name <span className="muted">(optional)</span></label><input id="rName" name="name" autoComplete="name" maxLength={120} defaultValue={v?.profile.first_name ?? ""} /></div>
            <div className="fld"><label htmlFor="rEmail">Your email <span className="muted">(optional, so we can ask you more)</span></label><input id="rEmail" name="email" type="email" autoComplete="email" maxLength={200} defaultValue={v?.email ?? ""} /></div>
            <div style={{ position: "absolute", left: "-9999px" }} aria-hidden="true"><label htmlFor="rWeb">Leave empty</label><input id="rWeb" name="website" tabIndex={-1} autoComplete="off" /></div>
            <button className="btn btn-dark" type="submit" style={{ justifySelf: "start" }}>Send report</button>
          </form>
        )}
      </main>
    </Shell>
  );
}
