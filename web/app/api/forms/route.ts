import { z } from "zod";
import { saveAndNotify } from "@/app/actions/contact";
import { admin } from "@/lib/supabase/server";

// Enquiry forms on content pages (group retreats, gift cards, list your retreat) post here via /assets/forms.js.
const Body = z.object({
  form: z.enum(["group", "gift", "host-lead", "newsletter"]),
  fields: z.record(z.string(), z.string().max(3000)),
});

const seen = new Map<string, number>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const now = Date.now();
  if ((seen.get(ip) ?? 0) > now - 10_000) return Response.json({ ok: false, error: "Too many messages, please wait a moment." }, { status: 429 });
  seen.set(ip, now);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
  const f = parsed.data.fields;
  if (parsed.data.form === "newsletter") {
    const address = z.string().trim().toLowerCase().max(200).email().safeParse(f.email);
    if (!address.success) return Response.json({ ok: false, error: "Please check your email address." }, { status: 400 });
    const { error } = await admin().from("newsletter_subscribers").upsert({ email: address.data, source: "home", unsubscribed_at: null }, { onConflict: "email" });
    return error ? Response.json({ ok: false, error: "Sorry, that didn’t work. Please try again." }, { status: 500 }) : Response.json({ ok: true });
  }
  const email = Object.entries(f).find(([k, v]) => /email/i.test(k) && /@/.test(v))?.[1];
  const name = (Object.entries(f).find(([k]) => /your name/i.test(k)) ?? Object.entries(f).find(([k]) => /name/i.test(k) && !/recipient/i.test(k)))?.[1] ?? "Website visitor";
  if (!email) return Response.json({ ok: false, error: "Please add your email." }, { status: 400 });
  const message = Object.entries(f).map(([k, v]) => `${k}: ${v}`).join("\n");
  if (!(await saveAndNotify({ name, email, topic: parsed.data.form, message }))) return Response.json({ ok: false, error: "Sorry, that didn’t send. Please wait a little and try again." }, { status: 500 });
  return Response.json({ ok: true });
}
