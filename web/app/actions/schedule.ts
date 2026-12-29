"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/lib/supabase/server";
import { requireHost } from "@/lib/auth";
import { notify } from "@/lib/emails";
import { scanText } from "@/lib/scan.ts";

const Day = z.object({ title: z.string().max(120), items: z.array(z.object({ time: z.string().max(5), title: z.string().max(120), kind: z.enum(["yoga", "meal", "activity", "free", "travel"]), note: z.string().max(200).optional() })).max(40) });

export async function saveSchedule(f: FormData) {
  const v = await requireHost();
  const dateId = String(f.get("date_id"));
  const back = `/host/dates/${dateId}/schedule`;
  const db = admin();
  const { data: d } = await db.from("retreat_dates").select("id, retreat:retreats!inner(host_id, title)").eq("id", dateId).maybeSingle();
  const retreat = d?.retreat as unknown as { host_id: string; title: string } | undefined;
  if (!d || retreat!.host_id !== v.host.id) redirect("/host/bookings");
  let days: z.infer<typeof Day>[];
  try { days = z.array(Day).max(60).parse(JSON.parse(String(f.get("days") ?? "[]"))); } catch { redirect(`${back}?error=${encodeURIComponent("Couldn’t read the schedule. Please try again.")}`); }
  const welcome = String(f.get("welcome_note") ?? "").slice(0, 1500) || null;
  const flags = scanText([welcome ?? "", ...days!.flatMap((x) => [x.title, ...x.items.map((i) => `${i.title} ${i.note ?? ""}`)])].join("\n"));
  if (flags.length) redirect(`${back}?error=${encodeURIComponent(`No contact details on schedules, please remove: ${flags.map((x) => x.match).join(", ")}`)}`);
  const publish = f.get("intent") === "publish";
  const { data: old } = await db.from("schedules").select("version, published_at, draft").eq("retreat_date_id", dateId).maybeSingle();
  const template = String(f.get("template") ?? "classic");
  // Once guests can see a schedule, "Save draft" keeps the changes to one side until the host publishes.
  const { error } = old?.published_at && !publish
    ? await db.from("schedules").update({ draft: { days: days!, welcome_note: welcome, template } }).eq("retreat_date_id", dateId)
    : await db.from("schedules").upsert({
    retreat_date_id: dateId, days: days!, welcome_note: welcome, template, draft: null, updated_at: new Date().toISOString(),
    ...(publish ? { published_at: new Date().toISOString(), version: (old?.version ?? 0) + 1 } : {}),
  }, { onConflict: "retreat_date_id" });
  if (error) redirect(`${back}?error=${encodeURIComponent("Couldn’t save the schedule. Please try again.")}`);
  if (publish) {
    // Every guest on this date gets the change (no personal data in the email, just a link).
    const { data: bookings } = await db.from("bookings").select("ref, guest:profiles(email)").eq("retreat_date_id", dateId).eq("status", "confirmed");
    for (const b of bookings ?? []) await notify.scheduleUpdated((b.guest as unknown as { email: string }).email, retreat!.title, b.ref);
  }
  redirect(`${back}?saved=${publish ? "published" : "1"}`);
}
