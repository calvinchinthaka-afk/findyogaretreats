import { Shell } from "@/components/Shell";
import { requireViewer } from "@/lib/auth";
import { updatePassword } from "@/app/actions/auth";
import { heard } from "@/lib/say.ts";

export const metadata = { title: "Choose a new password | FindYogaRetreats", robots: { index: false } };

export default async function Reset({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireViewer("/reset-password");
  const sp = await searchParams;
  return (
    <Shell>
      <main className="wrap app-page" style={{ maxWidth: 520 }}>
        <h1>Choose a new password</h1>
        {sp.error && <p className="notice error">{sp.error === "short" ? "Use at least 10 characters." : heard(sp.error)}</p>}
        <form action={updatePassword} className="panel stack">
          <div className="fld"><label htmlFor="pw">New password</label><input id="pw" name="password" type="password" autoComplete="new-password" minLength={10} required /></div>
          <button className="btn btn-primary" type="submit">Save password</button>
        </form>
      </main>
    </Shell>
  );
}
