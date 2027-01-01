"use server";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { getViewer, requireHost, moderatorEmails } from "@/lib/auth";
import { notify } from "@/lib/emails";
import { hostDid } from "@/lib/record";
import { change } from "@/lib/activity.ts";
import { designsFor, PRODUCTS } from "@/lib/merch";
import { scanText } from "@/lib/scan.ts";
import { say } from "@/lib/say.ts";

/** "Yes, I want this": generate a design for every product from the host's own details. */
export async function optInMerch() {
  const v = await requireHost("/host/merch");
  const db = admin();
  const { data: r } = await db.from("retreats").select("title, location").eq("host_id", v.host.id).eq("status", "live").limit(1).maybeSingle();
  const designs = designsFor(v.host.name, r?.title ?? null, r?.location ?? v.host.location);
  await db.from("merch_designs").delete().eq("host_id", v.host.id).eq("status", "draft");
  // Designs already approved or on sale stay as they are, so "Start again" never makes a second copy.
  const { data: kept } = await db.from("merch_designs").select("product").eq("host_id", v.host.id);
  const fresh = Object.entries(designs).filter(([product]) => !kept?.some((k) => k.product === product));
  if (fresh.length) await db.from("merch_designs").insert(fresh.map(([product, design]) => ({ host_id: v.host.id, template: "auto-1", product, design, price_pence: PRODUCTS[product].price })));
  if (fresh.length) await hostDid(v, { entity: "merch", action: "create", label: v.host.name });
  redirect("/host/merch?created=1");
}

export async function updateDesign(f: FormData) {
  const v = await requireHost("/host/merch");
  const id = String(f.get("id"));
  const line1 = String(f.get("line1") ?? "").trim().slice(0, 26), line2 = String(f.get("line2") ?? "").trim().slice(0, 40);
  if (scanText(`${line1} ${line2}`).length) redirect(`/host/merch?error=${say("No contact details, links or social handles on merch.")}`);
  const db = admin();
  const { data: m } = await db.from("merch_designs").select("design, host_id").eq("id", id).single();
  if (m?.host_id !== v.host.id) redirect("/host/merch");
  const approve = f.get("intent") === "approve";
  await db.from("merch_designs").update({ design: { ...(m!.design as object), line1, line2 }, host_approved: approve, status: approve ? "approved" : "draft" }).eq("id", id);
  const was = m!.design as { line1?: string; line2?: string };
  const changes = [...change("First line", was.line1, line1), ...change("Second line", was.line2, line2)];
  if (approve || changes.length) await hostDid(v, { entity: "merch", id, action: approve ? "approve" : "edit", label: v.host.name, changes, merge: !approve });
  if (approve) await notify.moderators(await moderatorEmails("magazine"), `Merch design to check: ${v.host.name}`, "/moderate/merch", "A host approved a merch design. Please check it before it goes on sale.");
  redirect("/host/merch?saved=1");
}

/** Guests (or the host, for welcome packs) request items. Sent to the print partner once it's connected. */
export async function orderMerch(f: FormData) {
  const slug = String(f.get("slug"));
  const v = await getViewer();
  if (!v) redirect(`/signin?next=/merch/${slug}`);
  const id = String(f.get("design_id"));
  const { data: m } = await admin().from("merch_designs").select("id, status").eq("id", id).maybeSingle();
  if (m?.status !== "live") redirect(`/merch/${slug}`);
  await admin().from("merch_orders").insert({ design_id: id, user_id: v.id, size: String(f.get("size") ?? "") || null, quantity: Math.max(1, Math.min(50, Number(f.get("quantity")) || 1)) });
  redirect(`/merch/${slug}?ordered=1`);
}
