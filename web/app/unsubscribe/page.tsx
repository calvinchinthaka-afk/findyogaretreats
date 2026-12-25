import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { admin } from "@/lib/supabase/server";

export const metadata = { title: "Unsubscribe | FindYogaRetreats", robots: { index: false } };
const ID = /^[0-9a-f-]{36}$/i;

async function unsubscribe(f: FormData) {
  "use server";
  const id = String(f.get("id") ?? "");
  if (!ID.test(id)) redirect("/unsubscribe");
  const { error } = await admin().from("newsletter_subscribers").update({ unsubscribed_at: new Date().toISOString() }).eq("id", id);
  redirect(error ? `/unsubscribe?id=${id}&error=1` : "/unsubscribe?done=1");
}

export default async function Unsubscribe({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 560 }}>
        <h1>{sp.done ? "You’re unsubscribed" : "Stop our emails?"}</h1>
        {sp.error && <p className="notice error">That didn’t work. Please try again, or <a href="/contact">contact us</a>.</p>}
        {sp.done ? <p>We won’t send you the newsletter or magazine again. Emails about your bookings aren’t affected.</p>
          : sp.id && ID.test(sp.id) ? (
            <form action={unsubscribe}><p>You’ll stop getting our newsletter and magazine. Emails about your bookings aren’t affected.</p>
              <input type="hidden" name="id" value={sp.id} /><button className="btn btn-primary" type="submit">Unsubscribe</button></form>
          ) : <p>Please use the unsubscribe link at the bottom of one of our emails, or <a href="/contact" style={{ textDecoration: "underline" }}>contact us</a> and we’ll do it for you.</p>}
      </main>
    </Shell>
  );
}
