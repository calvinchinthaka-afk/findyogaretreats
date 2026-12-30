// Emily, the digital yogi: a chat guide that finds retreats and teachers from our own listings.
// Uses Claude (Anthropic API) when ANTHROPIC_API_KEY is set; without it, Emily falls back to a simple keyword search.
import { searchRetreats, getRetreatBySlug, TYPE_LABEL, type RetreatWithParts } from "@/lib/retreats";
import { POLICY_LABEL } from "@/lib/format";
import { ageText, levelText, GUESTS } from "@/lib/retreat-details";
import { listTeachers, langName } from "@/lib/teachers";
import { env } from "@/lib/env";
import Anthropic from "@anthropic-ai/sdk";

export type EmilyMsg = { role: "user" | "assistant"; content: string };
export type EmilyRetreat = { slug: string; title: string; place: string; days: number; from: number | null; image: string | null; next: string | null };
export type EmilyTeacher = { slug: string; name: string; place: string; styles: string[]; photo: string | null };
export type EmilyContext = { retreat?: string; area?: "host" | "account" | "moderate" | "retreat" | "site" };
export type EmilyResult = { reply: string; retreats: EmilyRetreat[]; teachers: EmilyTeacher[]; live: boolean };


// Plain answers about the site, used by the AI and by the simple fallback.
const HELP: [RegExp, string][] = [
  [/forgot|reset|password/i, "No problem. On the sign-in page, choose “Forgot password?” and we’ll email you a link to set a new one."],
  [/host.*(sign|log) ?in|(sign|log) ?in.*host/i, "Hosts sign in on the For hosts page, or the Hosts tab on the sign-in page. You’ll go straight to your host dashboard."],
  [/account.*book|book.*account|need an account/i, "Yes, you need a free account to book, so you can see your booking, message the host and get refunds if plans change."],
  [/delete.*account|close.*account/i, "Send us a message on the Contact page from the email address you signed up with and we’ll close your account. If you have an upcoming trip, cancel it first."],
  [/insurance/i, "Hosts need public liability insurance that covers yoga teaching. We check the certificate and its expiry date, and ask for the renewal each year."],
  [/commission|fee|cost to list|how much.*(take|charge)/i, () => `Listing is free. We take ${Math.round(env.rates.commission * 100)}% commission on bookings, plus ${Math.round(env.rates.intlCardFee * 100)}% on international cards. No other fees.`] as unknown as [RegExp, string],
  [/paid|payout|get my money/i, "Guests pay us through Stripe. We release your share on a fixed schedule as the retreat starts, straight to your bank."],
  [/wish ?list|favou?rite|save (a|this|my|retreat|teacher)|shortlist/i, "Tap the heart on any retreat, teacher or guide and it goes on your wishlist. You don’t need an account, but signing in keeps the list and lets you see it on your other devices."],
  [/share (a|my|this|the) (list|wish)|plan.*with friends/i, "Open your wishlist, then “Share your list”. You get a link you can send to friends. It shows what you saved, but not your name, and you can turn it off at any time."],
  [/(link|add|invite|another) .*teacher|teacher.*(link|add) /i, "Open your host dashboard, then Teachers. Give each teacher a page, then tick who teaches each retreat on its Team step. You can also invite a teacher who already has a page here."],
  [/course|academy|training for hosts/i, "Three free courses for hosts are coming soon: Become a Retreat Leader, Host the Smart Way and Fill Your Retreat."],
  [/check|verif/i, "We check every host: identity with Stripe, teaching certificates with the school or Yoga Alliance, insurance, and a short video call of the venue."],
  [/become a host|list my retreat|start hosting/i, "Create a host account on the For hosts page, set up payouts with Stripe, upload your certificate and insurance, then write your listing. Most hosts are live within a week."],
];
export const helpAnswer = (q: string) => { for (const [re, a] of HELP) if (re.test(q)) return typeof a === "function" ? (a as () => string)() : a; return null; };

export const EMILY_MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";

const toRetreat = (r: RetreatWithParts): EmilyRetreat => {
  const prices = r.dates.map((d) => d.price_pp_pence).filter((p) => p > 0);
  return { slug: r.slug, title: r.title, place: [r.location, r.country].filter(Boolean).join(", "), days: r.days,
    from: prices.length ? Math.min(...prices) / 100 : null, image: r.images?.[0] ?? null, next: r.dates[0]?.start_date ?? null };
};

async function findRetreats(a: { where?: string; type?: string; month?: string; max_price_gbp?: number; level?: string }) {
  const list = await searchRetreats({ q: a.where || undefined, type: a.type || undefined, month: a.month || undefined, maxPrice: a.max_price_gbp || undefined, level: a.level || undefined, sort: "soonest" }, 6);
  return list.map(toRetreat);
}

/** Everything a guest might ask about one retreat: venue, rooms, food, dates, prices, refund terms. */
async function retreatDetails(slug: string) {
  const r = await getRetreatBySlug(slug);
  if (!r || r.status !== "live") return null;
  const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB")}`;
  return {
    title: r.title, place: [r.location, r.country].filter(Boolean).join(", "), days: r.days, level: levelText(r), styles: r.styles,
    types: r.types.map((t) => TYPE_LABEL[t] ?? t), summary: r.summary, description: (r.description ?? "").slice(0, 1500), included: r.inclusions,
    who_can_come: r.details?.guests ? GUESTS[r.details.guests] : undefined, good_for: r.details?.suits, ages: r.details ? ageText(r.details) : undefined, no_experience_needed: r.details?.no_experience,
    special: r.details?.special, surroundings: r.details?.surroundings, diets: r.details?.diets,
    extras_when_booking: (r.booking_options?.extras ?? []).map((x) => ({ name: x.name, price: `${gbp(x.price_pence)} per ${x.per}` })),
    extra_nights: r.booking_options?.night ? `${gbp(r.booking_options.night.price_pence)} per person per night, up to ${r.booking_options.night.max}` : undefined,
    host: r.host?.name, venue: r.venue ? { name: r.venue.name, region: r.venue.region, wifi: r.venue.wifi, house_rules: r.venue.house_rules } : null,
    rooms: r.room_options.filter((o) => o.active).map((o) => ({ name: o.name, about: o.description, extra_per_person: o.supplement_pence ? gbp(o.supplement_pence) : "included" })),
    dates: r.dates.filter((d) => d.status === "open").slice(0, 6).map((d) => ({ start: d.start_date, end: d.end_date, price_pp: gbp(d.price_pp_pence), deposit_pp: gbp(d.deposit_pp_pence), places_left: d.spots_left })),
    cancellation_policy: POLICY_LABEL[r.cancellation_policy], balance_due: r.balance_rule === "on_arrival" ? "on arrival" : "30 days before the start",
  };
}

async function findTeachers(a: { query?: string }) {
  const all = await listTeachers({}, 200);
  const norm = (x: string) => x.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = norm(a.query ?? "").split(/\s+/).filter((w) => w.length > 2 && !["yoga", "teacher", "teachers", "who", "speaks", "with", "and", "the"].includes(w));
  const hits = all.filter((t) => {
    const hay = norm([t.display_name, t.location, t.country, t.tagline, ...t.styles, ...t.expertise, ...t.languages.map(langName)].filter(Boolean).join(" "));
    return words.every((w) => hay.includes(w));
  });
  return hits.slice(0, 6).map((t) => ({ slug: t.slug, name: t.display_name, place: [t.location, t.country].filter(Boolean).join(", "), styles: t.styles, photo: t.photo_url }));
}

const SYSTEM = () => `You are Emily, the digital yogi at FindYogaRetreats, a UK yoga retreat booking site. Today is ${new Date().toISOString().slice(0, 10)}.
Help people choose a yoga retreat or teacher. Be warm, calm and brief: two to four short sentences, plain British English, prices in pounds. Your replies may be read aloud.
Always use the search tools before recommending anything, and only recommend retreats and teachers the tools return. Never invent retreats, prices, dates or policies.
Ask one short question at a time if you need to know where, when, budget or level. Retreat types: ${Object.entries(TYPE_LABEL).map(([k, v]) => `${k} (${v})`).join(", ")}.
People book on the retreat page: say so, and that the full price, deposit and refund terms are shown there before paying. You can't take bookings, payments or personal details yourself.
You can also answer questions about using the site. Facts: ${HELP.map(([, a]) => (typeof a === "function" ? (a as () => string)() : a)).join(" ")}
No medical advice: suggest they check with their doctor and the host. If you don't know, say so and suggest the Help page or contacting the team.`;

const TOOLS: Anthropic.Tool[] = [
  { name: "search_retreats", description: "Search live retreats on FindYogaRetreats.", input_schema: { type: "object", properties: {
    where: { type: "string", description: "Country, region or town, e.g. Portugal, Bali" },
    type: { type: "string", enum: Object.keys(TYPE_LABEL) },
    month: { type: "string", description: "Start month as YYYY-MM" },
    max_price_gbp: { type: "number", description: "Maximum price per person in pounds" },
    level: { type: "string", enum: ["beginner", "intermediate", "advanced", "all"] } } } },
  { name: "search_teachers", description: "Search yoga teachers by name, place, style, expertise or language.", input_schema: { type: "object", properties: {
    query: { type: "string", description: "Words to match, e.g. 'Yin Bali' or 'Spanish'" } } } },
  { name: "get_retreat_details", description: "Full details of one retreat: venue, rooms, food and inclusions, dates, prices, deposit and refund terms.", input_schema: { type: "object", properties: {
    slug: { type: "string", description: "The retreat's slug, from search results or the page the person is on" } }, required: ["slug"] } },
];


export async function emilyReply(history: EmilyMsg[], ctx: EmilyContext = {}): Promise<EmilyResult> {
  const recent = history.slice(-12);
  // A conversation has to open with the visitor.
  const msgs = recent.slice(Math.max(0, recent.findIndex((m) => m.role === "user"))).map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));
  const last = [...msgs].reverse().find((m) => m.role === "user")?.content ?? "";
  const key = process.env.ANTHROPIC_API_KEY;
  const retreats: EmilyRetreat[] = [], teachers: EmilyTeacher[] = [];

  const slug = ctx.retreat?.replace(/[^a-z0-9-]/g, "");
  if (!key) {
    if (slug && /room|venue|stay|sleep|food|meal|vegan|included|include|price|cost|deposit|date|when|refund|cancel|wifi/i.test(last)) {
      const d = await retreatDetails(slug);
      if (d) {
        const bits = [
          /room|stay|sleep/i.test(last) && d.rooms.length ? `Rooms: ${d.rooms.map((o) => `${o.name} (${o.extra_per_person === "included" ? "included" : `+${o.extra_per_person} pp`})`).join(", ")}.` : "",
          /food|meal|vegan|included|include/i.test(last) && d.included.length ? `Included: ${d.included.join(", ")}.` : "",
          /venue|wifi/i.test(last) && d.venue ? `You’ll stay at ${d.venue.name}${d.venue.region ? ` in ${d.venue.region}` : ""}.${d.venue.wifi ? ` Wi-fi: ${d.venue.wifi}.` : ""}` : "",
          /price|cost|deposit|date|when/i.test(last) && d.dates.length ? `Next dates: ${d.dates.slice(0, 3).map((x) => `${x.start} from ${x.price_pp} (deposit ${x.deposit_pp})`).join("; ")}.` : "",
          /refund|cancel/i.test(last) ? `Cancellation policy: ${d.cancellation_policy}. The refund table on this page shows what you’d get back by date.` : "",
        ].filter(Boolean);
        if (bits.length) return { reply: bits.join(" "), retreats: [], teachers: [], live: false };
      }
    }
    const help = helpAnswer(last);
    if (help) return { reply: help, retreats: [], teachers: [], live: false };
    // Without the AI connection: a plain search on the words they used.
    const [r, t] = await Promise.all([findRetreats({ where: last.replace(/\b(yoga|retreats?|in|a|for|me|find|i want|looking)\b/gi, " ").trim().split(/\s+/).slice(-1)[0] }), findTeachers({ query: last })]);
    const reply = r.length || t.length
      ? "Here’s what I found for you. Tap one to see the full price, dates and refund terms."
      : "I couldn’t find a match for that yet. Try a country, a style like Yin, or a month.";
    return { reply, retreats: r, teachers: t, live: false };
  }

  const where = slug ? `The person is looking at the retreat with slug "${slug}". For questions about it (venue, rooms, food, dates, prices, refunds), call get_retreat_details with that slug first.`
    : ctx.area === "host" ? "The person is a host in their host dashboard. Help them with hosting questions and using the dashboard; send them to the Help page or the team for account-specific problems."
    : ctx.area === "moderate" ? "The person is on our moderation team. Help with how the site works; don't reveal guests' personal details."
    : ctx.area === "account" ? "The person is signed in and looking at their own account (trips, messages, wishlist)." : "";
  const client = new Anthropic({ apiKey: key });
  const messages: Anthropic.MessageParam[] = msgs.map((m) => ({ role: m.role, content: m.content }));
  try {
    for (let round = 0; round < 5; round++) {
      const res = await client.messages.create({
        model: EMILY_MODEL, max_tokens: 4000, output_config: { effort: "low" },
        system: SYSTEM() + (where ? `\n${where}` : ""), tools: TOOLS, messages,
      });
      if (res.stop_reason === "refusal") break;
      const text = res.content.filter((c): c is Anthropic.TextBlock => c.type === "text").map((c) => c.text).join("\n").trim();
      const calls = res.content.filter((c): c is Anthropic.ToolUseBlock => c.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !calls.length) {
        // Show the cards Emily actually talks about; if she names none, show what she found.
        const said = (x: string) => text.toLowerCase().includes(x.toLowerCase());
        const r = retreats.filter((x) => said(x.title)), t = teachers.filter((x) => said(x.name));
        return { reply: text || "Could you tell me a little more about what you’re looking for?", retreats: (r.length || t.length ? r : retreats).slice(0, 6), teachers: (r.length || t.length ? t : teachers).slice(0, 6), live: true };
      }
      messages.push({ role: "assistant", content: res.content });
      const results: Anthropic.ToolResultBlockParam[] = [];
      for (const call of calls) {
        const args = (call.input ?? {}) as Record<string, unknown>;
        let out: unknown = [];
        if (call.name === "search_retreats") { const r = await findRetreats(args); out = r; for (const x of r) if (!retreats.some((y) => y.slug === x.slug)) retreats.push(x); }
        if (call.name === "get_retreat_details") out = (await retreatDetails(String(args.slug ?? slug ?? ""))) ?? { error: "Not found" };
        if (call.name === "search_teachers") { const t = await findTeachers(args as { query?: string }); out = t; for (const x of t) if (!teachers.some((y) => y.slug === x.slug)) teachers.push(x); }
        results.push({ type: "tool_result", tool_use_id: call.id, content: JSON.stringify(out).slice(0, 8000) });
      }
      messages.push({ role: "user", content: results });
    }
  } catch (e) {
    console.error("Emily:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
  }
  return { reply: "Sorry, I’m having trouble right now. You can still search retreats and teachers above.", retreats: retreats.slice(0, 6), teachers: teachers.slice(0, 6), live: true };
}
