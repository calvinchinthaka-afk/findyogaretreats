import { getViewer } from "@/lib/auth";
import Anthropic from "@anthropic-ai/sdk";
import { EMILY_MODEL } from "@/lib/emily";

// Emily's writing help for profile and listing text boxes. Signed-in people only.
const FIELDS: Record<string, string> = {
  bio: "a short 'About me' for a yoga retreat guest profile",
  why_yoga: "'Why I practise yoga' for a guest profile",
  retreat_goals: "'What I want from a retreat' for a guest profile",
  host_bio: "an 'About us' for a yoga retreat host's public page",
  teacher_story: "a section of a yoga teacher's public profile",
  retreat_description: "a yoga retreat listing description",
};

export async function POST(req: Request) {
  if (!(await getViewer())) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: "Emily’s writing help switches on soon." }, { status: 503 });
  let b: { field?: string; text?: string; hint?: string } = {};
  try { b = await req.json(); } catch {}
  const what = FIELDS[b.field ?? ""] ?? "a short piece of profile text";
  const text = (b.text ?? "").slice(0, 3000);
  const prompt = text.trim()
    ? `Improve this text for ${what}. Keep the person's meaning, facts and voice; first person; warm, plain British English; no hype, no emojis, no medical claims; about the same length or a little shorter.\n\nText:\n${text}`
    : `Write ${what} in first person, 2–3 short sentences, warm and plain British English, no hype or emojis. ${b.hint ? `Notes: ${b.hint}` : "Leave easy gaps like [your city] where you need facts you don't have."}`;
  try {
    const res = await new Anthropic({ apiKey: key }).messages.create({
      model: EMILY_MODEL, max_tokens: 4000, output_config: { effort: "low" },
      system: "You are Emily, the writing helper at FindYogaRetreats. Return only the finished text, nothing else. Never add contact details, links or prices.",
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") return Response.json({ error: "Emily couldn’t write that one." }, { status: 422 });
    const out = res.content.filter((c): c is Anthropic.TextBlock => c.type === "text").map((c) => c.text).join("\n").trim();
    return Response.json({ text: out });
  } catch (e) {
    console.error("Emily write:", e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : e);
    return Response.json({ error: "Emily couldn’t write that just now." }, { status: 502 });
  }
}
