"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/auth";
import { scanText } from "@/lib/scan.ts";

/** Make a link to the saved list, or change the name on it. The link stays the same until it is turned off. */
export async function shareList(f: FormData) {
  const v = await requireViewer("/wishlist");
  const name = String(f.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || "My yoga retreat list";
  if (scanText(name).length) redirect("/wishlist?error=name#share");
  const db = admin();
  const { data: old } = await db.from("shared_lists").select("token").eq("user_id", v.id).maybeSingle();
  const { error } = old
    ? await db.from("shared_lists").update({ name }).eq("user_id", v.id)
    : await db.from("shared_lists").insert({ user_id: v.id, name, token: randomBytes(18).toString("base64url") });
  redirect(`/wishlist?${error ? "error=share" : "shared=1"}#share`);
}

/** The old link stops working straight away. Sharing again makes a new one. */
export async function stopSharing() {
  const v = await requireViewer("/wishlist");
  await admin().from("shared_lists").delete().eq("user_id", v.id);
  redirect("/wishlist?shared=0#share");
}
