import { Shell } from "@/components/Shell";
import { readContent } from "@/lib/content";

export const metadata = { title: "Page not found | FindYogaRetreats", description: "Sorry, we couldn’t find that page. Search yoga retreats, browse destinations or go to the homepage.", robots: { index: false } };

export default function NotFound() {
  const c = readContent("404");
  return <Shell><div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: c?.html ?? "<main class='wrap app-page'><h1>Page not found</h1></main>" }} /></Shell>;
}
