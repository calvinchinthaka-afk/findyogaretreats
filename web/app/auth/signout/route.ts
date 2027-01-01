import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  // A link or picture on another website must not be able to sign people out.
  if (req.headers.get("sec-fetch-site") === "cross-site") return NextResponse.redirect(new URL("/account", req.url));
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/", req.url));
}
