import { NextResponse } from "next/server";
import { admin } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/env";

// Host referral link: findyogaretreats.com/r/<host-slug>. Guests who book through it count as the
// host's own guests, so the host pays the lower referral commission. Remembered for 30 days.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isConfigured.supabase()) return NextResponse.redirect(new URL("/", req.url));
  const { data: host } = await admin().from("hosts").select("id, slug").eq("slug", slug).maybeSingle();
  const res = NextResponse.redirect(new URL(host ? `/hosts/${host.slug}` : "/", req.url));
  if (host) res.cookies.set("fyr_ref", host.id, { maxAge: 30 * 86400, httpOnly: true, sameSite: "lax", path: "/" });
  return res;
}
