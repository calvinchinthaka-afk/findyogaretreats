import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { safePath } from "@/lib/safe-next.ts";
import { isId, isKind } from "@/lib/saved-cookie.ts";
import { isSaved, setSaved } from "@/lib/saves";

/**
 * Heart button: saves or removes a retreat, teacher or guide. No account needed.
 * main.js sends it in the background and gets an answer; without scripts it is a plain form that goes back to the page.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const quiet = req.headers.get("x-fyr") === "1";
  const kind = String(form.get("kind") ?? "retreat"), id = String(form.get("id") ?? form.get("retreat_id") ?? "");
  const ok = isKind(kind) && isId(id);
  const asked = form.get("want");
  const on = ok && (asked === "1" || asked === "0" ? asked === "1" : !(await isSaved(kind, id)));
  const done = ok && (await setSaved({ kind, id }, on));
  if (quiet) return NextResponse.json({ ok: done, saved: on, signedIn: !!(await getViewer()) }, { status: done ? 200 : 400, headers: { "Cache-Control": "no-store" } });
  const from = new URL(req.headers.get("referer") ?? "/", req.url);
  return NextResponse.redirect(new URL(safePath(String(form.get("back") ?? "") || from.pathname + from.search, "/wishlist"), req.url), 303);
}
