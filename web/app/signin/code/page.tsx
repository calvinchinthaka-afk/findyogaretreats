import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { TwoStep } from "@/components/TwoStep";
import { isModerator, requireViewer } from "@/lib/auth";
import { safePath } from "@/lib/safe-next.ts";

export const metadata: Metadata = { title: "Two-step login | FindYogaRetreats", robots: { index: false } };

/** Staff type the code from their phone here. Guests and hosts never see this page. */
export default async function TwoStepPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams, next = safePath(sp.next ?? "/moderate"), v = await requireViewer("/signin/code");
  const manage = !!sp.manage && v.coded && isModerator(v);
  if (!v.needsCode && !manage) redirect(next);
  return (
    <Shell footer={false}>
      <main className="wrap app-page two-step">
        <h1>{manage ? "Your phones" : "Two-step login"}</h1>
        <div className="panel"><TwoStep next={next} manage={manage} /></div>
        <p className="small muted">Signed in as {v.email}. <a href="/auth/signout">Sign out</a></p>
      </main>
    </Shell>
  );
}
