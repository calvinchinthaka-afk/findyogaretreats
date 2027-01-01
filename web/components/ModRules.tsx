import { RULES, type RuleGroup } from "@/lib/moderator-rules.ts";

const pick = (keys?: RuleGroup["key"][]) => RULES.filter((g) => !keys || keys.includes(g.key));

/** The moderator list, to read. */
export function RuleGroups({ groups, folded }: { groups?: RuleGroup["key"][]; folded?: boolean }) {
  return <>{pick(groups).map((g) => {
    const list = <ul className="rule-list">{g.rules.map((r) => <li key={r.key}><b>{r.text}</b>{r.how && <small>{r.how}</small>}</li>)}</ul>;
    return folded ? <details key={g.key} className="rule-fold"><summary>{g.title}: what to check</summary>{list}</details>
      : <section key={g.key} className="panel mt-2"><h2>{g.title}</h2><p className="muted">{g.when}</p>{list}</section>;
  })}</>;
}

/** The same list with tick boxes, for a decision that needs every point checked first. */
export function RuleTicks({ groups }: { groups: RuleGroup["key"][] }) {
  return <>{pick(groups).map((g) => (
    <fieldset key={g.key} className="rule-ticks"><legend>{g.title}: tick each point you’ve checked</legend>
      {g.rules.map((r) => <label key={r.key} className="check"><input type="checkbox" name={`ok_${r.key}`} required /><span>{r.text}{r.how && <small>{r.how}</small>}</span></label>)}
    </fieldset>
  ))}</>;
}
