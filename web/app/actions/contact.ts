"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { saveAndNotify } from "@/lib/contact-save";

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
