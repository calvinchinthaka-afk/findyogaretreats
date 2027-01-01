import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safePath } from "@/lib/safe-next.ts";
import { landing } from "@/lib/landing";
import { mergeSaved } from "@/lib/saves";
import { say } from "@/lib/say.ts";

// Email confirmation, password-reset and Google sign-in links all land here.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const asked = url.searchParams.get("next");
  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) await mergeSaved(data.user.id);
    if (!error) return NextResponse.redirect(new URL(asked ? safePath(asked) : await landing(data.user.id), url.origin));
  }
  return NextResponse.redirect(new URL("/signin?error=" + say("That link has expired. Please try again."), url.origin));
}
