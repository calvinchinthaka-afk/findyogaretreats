"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { getViewer, moderatorEmails } from "@/lib/auth";
import { notify } from "@/lib/emails";
import { sendEmail, p } from "@/lib/email";
import { readReport, reportText, REPORT_TOPIC, samePage } from "@/lib/report.ts";

/** Anyone can report a problem, with or without an account or an email address. */
export async function sendReport(f: FormData) {
  const read = readReport(f), page = samePage(String(f.get("page") ?? ""), "https://site.invalid");
  const back = (q: string) => `/report?${q}${page ? `&page=${encodeURIComponent(page)}` : ""}#report`;
  if ("error" in read) redirect(read.error === "robot" ? "/report?sent=1#report" : back(`error=${read.error}`));
  const r = { ...read.value, email: read.value.email.trim().toLowerCase() }, v = await getViewer(), db = admin();
  // Enough for real people, and a limit for anyone flooding the queue.
  const { count } = await db.from("contact_messages").select("id", { count: "exact", head: true }).eq("topic", REPORT_TOPIC).eq("email", r.email).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  // Reports without an email share one count, so a flood only stops the emails: every report is still saved and read.
  const sent = count ?? 0, quiet = !r.email && sent >= 30;
  if (sent >= (r.email ? 5 : 1000)) redirect(back("error=busy"));
  const { error } = await db.from("contact_messages").insert({ name: r.name, email: r.email, topic: REPORT_TOPIC, message: reportText(r), user_id: v?.id ?? null });
  if (error) { console.error("[report]", error.message); redirect(back("error=save")); }
  if (!quiet) await notify.moderators(await moderatorEmails("messages"), r.kind === "scam" || r.kind === "unsafe" ? "Urgent: someone reported a problem" : "Someone reported a problem", "/moderate/reports", "A new report is waiting for you.");
  if (r.email) await sendEmail(r.email, "We’ve got your report", p("Thank you for telling us. A real person will read your report and look into it.") + p("If someone is in danger, please call the local emergency number.") + p("If you didn’t send a report, you can ignore this email."));
  redirect("/report?sent=1#report");
}
