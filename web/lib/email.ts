import { Resend } from "resend";
import { env } from "./env";
import { esc } from "./format";

/** Sends an email with Resend. Answers false if it wasn't accepted. Without RESEND_API_KEY (local development) it prints it to the console instead. */
export async function sendEmail(to: string | string[], subject: string, html: string, replyTo?: string): Promise<boolean> {
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!list.length) return true;
  if (!env.resendApiKey) {
    console.log(`[email] to=${list.join(",")} subject=${subject}\n${html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600)}`);
    return true;
  }
  try {
    const resend = new Resend(env.resendApiKey);
    const { error } = await resend.emails.send({ from: env.emailFrom, to: list, subject, html: layout(subject, html), replyTo });
    if (error) console.error("[email] failed", subject, error);
    return !error;
  } catch (e) {
    console.error("[email] failed", subject, e);
    return false;
  }
}

/** One email to many people, 100 at a time, so a long list finishes in one go. Answers how many weren't accepted. */
export async function sendMany(list: { to: string; subject: string; html: string }[]): Promise<number> {
  if (!env.resendApiKey) { console.log(`[email] ${list.length} to send: ${list[0]?.subject ?? ""}`); return 0; }
  const resend = new Resend(env.resendApiKey);
  let missed = 0;
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    try {
      const { error } = await resend.batch.send(part.map((x) => ({ from: env.emailFrom, to: [x.to], subject: x.subject, html: layout(x.subject, x.html) })));
      if (error) { missed += part.length; console.error("[email] batch failed", error); }
    } catch (e) { missed += part.length; console.error("[email] batch failed", e); }
    if (i + 100 < list.length) await new Promise((ok) => setTimeout(ok, 600)); // Resend allows a few calls a second
  }
  return missed;
}

/** Plain, readable email wrapper in the site's colours. */
function layout(title: string, body: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f8f8f8;font-family:Inter,Arial,sans-serif;color:#33383c">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<p style="font-family:Georgia,serif;font-size:20px;color:#33383c;margin:0 0 20px">findyoga<em>retreats</em></p>
<div style="background:#fff;border-radius:14px;padding:26px 24px;line-height:1.55;font-size:15px">
<h1 style="font-family:Georgia,serif;font-weight:500;font-size:23px;margin:0 0 14px">${esc(title)}</h1>${body}</div>
<p style="font-size:12px;color:#666b70;margin-top:18px">FindYogaRetreats · <a href="${env.siteUrl}" style="color:#666b70">${env.siteUrl.replace(/^https?:\/\//, "")}</a></p>
</div></body></html>`;
}

export function button(href: string, label: string): string {
  return `<p style="margin:22px 0"><a href="${href}" style="background:#33383c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(label)}</a></p>`;
}

export function rows(items: [string, string][]): string {
  return `<table style="width:100%;border-collapse:collapse;margin:12px 0">${items
    .map(([k, v]) => `<tr><td style="padding:6px 0;color:#666b70">${esc(k)}</td><td style="padding:6px 0;text-align:right;font-weight:600">${esc(v)}</td></tr>`)
    .join("")}</table>`;
}

export const p = (s: string) => `<p style="margin:0 0 12px">${s}</p>`;
