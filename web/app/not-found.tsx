import { Shell } from "@/components/Shell";
import { readContent } from "@/lib/content";

export default function NotFound() {
  const c = readContent("404");
  return <Shell><div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: c?.html ?? "<main class='wrap app-page'><h1>Page not found</h1></main>" }} /></Shell>;
}
