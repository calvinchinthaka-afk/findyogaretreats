import { z } from "zod";
import { saveAndNotify } from "@/app/actions/contact";

// Enquiry forms on content pages (group retreats, gift cards, list your retreat) post here via /assets/forms.js.
const Body = z.object({
  form: z.enum(["group", "gift", "host-lead"]),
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
  const email = Object.entries(f).find(([k, v]) => /email/i.test(k) && /@/.test(v))?.[1];
  const name = Object.entries(f).find(([k]) => /name/i.test(k))?.[1] ?? "Website visitor";
  if (!email) return Response.json({ ok: false, error: "Please add your email." }, { status: 400 });
  const message = Object.entries(f).map(([k, v]) => `${k}: ${v}`).join("\n");
  await saveAndNotify({ name, email, topic: parsed.data.form, message });
  return Response.json({ ok: true });
}
