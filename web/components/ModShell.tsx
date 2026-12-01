import { Shell } from "./Shell";
import { SideNav } from "./SideNav";
import type { Viewer } from "@/lib/auth";

export function ModShell({ viewer, current, children }: { viewer: Viewer; current: string; children: React.ReactNode }) {
  return (
    <Shell>
      <div className="wrap side-layout">
        <SideNav viewer={viewer} current={current} area="moderate" />
        <main>{children}</main>
      </div>
    </Shell>
  );
}
