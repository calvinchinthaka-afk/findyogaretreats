import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export interface ContentPage {
  title: string; description: string; header: string; body_class: string; nav: string; footer: boolean;
  private: boolean; updated?: string | null; js: string[]; html: string; samples: Record<string, string>; jsonld?: string;
}

/** Marketing/content pages exported from ../src by `python3 build.py --web`. */
export const CONTENT_PAGES = [
  "about", "accessibility", "cancellation-policies", "destination", "destinations", "environmental-responsibility", "gift-cards",
  "group-retreats", "help", "how-it-works", "image-and-ai-use", "legal", "list-your-retreat", "match",
  "mission", "partnerships", "policies",
  "reviews-policy", "teacher-training", "trust-and-safety",
] as const;

/** `cards` replaces the sample retreat cards with real ones. */
export function readContent(name: string, cards?: string | null): ContentPage | null {
  const file = path.join(process.cwd(), "content", `${name}.json`);
  if (!existsSync(file)) return null;
  const page = JSON.parse(readFileSync(file, "utf8")) as ContentPage;
  let html = page.html;
  for (const [token, sample] of Object.entries(page.samples)) html = html.split(token).join(cards ?? sample);
  return { ...page, html };
}
