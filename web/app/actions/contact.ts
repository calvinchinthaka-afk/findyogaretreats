"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { getViewer } from "@/lib/auth";
import { env } from "@/lib/env";
import { sendEmail, p, rows } from "@/lib/email";
import { esc } from "@/lib/format";

const Contact = z.object({
  name: z.string().trim().min(1).max(120), email: z.string().trim().email(), topic: z.enum(["choosing", "booking", "hosting", "partnership", "other"]),
  ref: z.string().max(40).optional(), when: z.string().max(120).optional(), message: z.string().trim().min(5).max(5000),
  website: z.string().max(0).optional(), // honeypot: real people leave it empty
});

export async function sendContact(formData: FormData) {
  const parsed = Contact.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/contact?error=1#contactForm");
  const d = parsed.data;
  const v = await getViewer();
  const extra = [d.ref && `Booking reference: ${d.ref}`, d.when && `When: ${d.when}`].filter(Boolean).join("\n");
  const sent = await saveAndNotify({ name: d.name, email: d.email, topic: d.topic, message: extra ? `${d.message}\n\n${extra}` : d.message, userId: v?.id });
  if (!sent) redirect("/contact?error=save#contactForm");
  redirect("/contact?sent=1#contactForm");
}

/** Stores a contact/enquiry message, emails the team and sends the person a receipt. False if it couldn't be saved. */
export async function saveAndNotify(m: { name: string; email: string; topic: string; message: string; userId?: string }): Promise<boolean> {
  const db = admin();
  // Someone else's address could be typed here: five an hour is plenty, and the receipt never repeats the message.
  const { count } = await db.from("contact_messages").select("id", { count: "exact", head: true }).eq("email", m.email).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= 5) return false;
  const { error } = await db.from("contact_messages").insert({ name: m.name, email: m.email, topic: m.topic, message: m.message, user_id: m.userId ?? null });
  if (error) { console.error(error); return false; }
  if (env.supportEmail) {
    await sendEmail(env.supportEmail, `[${m.topic}] ${m.name}`, rows([["From", `${m.name} <${m.email}>`], ["Topic", m.topic]]) + `<p style="white-space:pre-line">${esc(m.message)}</p>`, m.email);
  }
  await sendEmail(m.email, "We’ve got your message", p("Hello, thanks for getting in touch. A real person will reply within one working day.") + p("If you didn’t write to us, you can ignore this email."));
  return true;
}
