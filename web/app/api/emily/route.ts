import { emilyReply, type EmilyMsg, type EmilyContext } from "@/lib/emily";

export const maxDuration = 60;

// Simple per-visitor limit so the AI bill can't run away.
const hits = new Map<string, number[]>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 30) return Response.json({ reply: "Let’s take a breath: you’ve asked a lot in a short time. Try again in a few minutes.", retreats: [], teachers: [] }, { status: 429 });
  hits.set(ip, [...recent, now]);

  let body: { messages?: EmilyMsg[]; context?: EmilyContext } = {};
  try { body = await req.json(); } catch {}
  const messages = (body.messages ?? []).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim());
  if (!messages.length || messages[messages.length - 1].role !== "user") return Response.json({ error: "No question" }, { status: 400 });
  const c = body.context ?? {};
  const context: EmilyContext = { retreat: typeof c.retreat === "string" ? c.retreat.slice(0, 120) : undefined, area: ["host", "account", "moderate", "retreat", "site"].includes(String(c.area)) ? c.area : "site" };
  return Response.json(await emilyReply(messages, context));
}
