// What a teacher offers besides the retreats listed here: classes, workshops, courses and so on.
export const PROGRAMME_KINDS: Record<string, string> = {
  class: "Regular class", workshop: "Workshop", course: "Course", training: "Teacher training", private: "One to one", online: "Online",
};
export type Programme = { name: string; kind: string; length?: string; about?: string };
export const MAX_PROGRAMMES = 8;

export function programmesFromForm(f: FormData): Programme[] {
  const col = (k: string) => f.getAll(k).map((x) => String(x).trim());
  const names = col("prog_name"), kinds = col("prog_kind"), lengths = col("prog_length"), abouts = col("prog_about");
  return names.flatMap((name, i) => (name ? [{ name: name.slice(0, 100), kind: Object.hasOwn(PROGRAMME_KINDS, kinds[i] ?? "") ? kinds[i] : "class", length: lengths[i]?.slice(0, 60) || undefined, about: abouts[i]?.slice(0, 600) || undefined }] : [])).slice(0, MAX_PROGRAMMES);
}
