import { ModShell } from "@/components/ModShell";
import { RuleGroups } from "@/components/ModRules";
import { requireModerator } from "@/lib/auth";

export const metadata = { title: "Moderator list | FindYogaRetreats", robots: { index: false } };

export default async function ModRulesPage() {
  const v = await requireModerator("/moderate/rules");
  return (
    <ModShell viewer={v} current="/moderate/rules">
      <div className="dash-top"><h1>Moderator list</h1></div>
      <p className="muted">What to check, so guests can trust every host, retreat and picture. The points for pictures and listings must be ticked before a listing can be approved.</p>
      <RuleGroups />
    </ModShell>
  );
}
