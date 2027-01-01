import "server-only";
import { admin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { sendEmail, p, rows } from "@/lib/email";
import { esc } from "@/lib/format";

/** Stores a contact/enquiry message, emails the team and sends the person a receipt. False if it couldn't be saved. */
export async function saveAndNotify(m: { name: string; email: string; topic: string; message: string; userId?: string }): Promise<boolean> {
  const db = admin(), email = m.email.trim().toLowerCase();
  // Someone else's address could be typed here: five an hour is plenty, and the receipt never repeats the message.
  const { count } = await db.from("contact_messages").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= 5) return false;
  const { error } = await db.from("contact_messages").insert({ name: m.name, email, topic: m.topic, message: m.message, user_id: m.userId ?? null });
  if (error) { console.error(error); return false; }
  if (env.supportEmail) {
    await sendEmail(env.supportEmail, `[${m.topic}] ${m.name}`, rows([["From", `${m.name} <${email}>`], ["Topic", m.topic]]) + `<p style="white-space:pre-line">${esc(m.message)}</p>`, email);
  }
  await sendEmail(email, "We’ve got your message", p("Hello, thanks for getting in touch. A real person will reply within one working day.") + p("If you didn’t write to us, you can ignore this email."));
  return true;
}
