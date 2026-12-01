import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

export interface ContentPage {
  title: string; description: string; header: string; body_class: string; nav: string; footer: boolean;
  private: boolean; js: string[]; html: string; samples: Record<string, string>;
}

/** Marketing/content pages exported from ../src by `python3 build.py --web`. */
export const CONTENT_PAGES = [
  "about", "article", "cancellation-policies", "compare", "destination", "destinations", "gift-cards",
  "group-retreats", "help", "host", "how-it-works", "journal", "legal", "list-your-retreat", "match",
  "retreat", "reviews-policy", "teacher", "teacher-training", "wishlist",
] as const;

export function readContent(name: string): ContentPage | null {
  const file = path.join(process.cwd(), "content", `${name}.json`);
  if (!existsSync(file)) return null;
  const page = JSON.parse(readFileSync(file, "utf8")) as ContentPage;
  let html = page.html;
  for (const [token, sample] of Object.entries(page.samples)) html = html.split(token).join(sample);
  return { ...page, html };
}
