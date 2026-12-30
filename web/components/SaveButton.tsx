import { Icon } from "./Icon";
import { isSaved, type SaveKind } from "@/lib/saves";

/** Heart. `round` sits on a photo; the other kind has a word next to it. main.js saves it without leaving the page. */
export async function SaveButton({ kind = "retreat", id, name, round, className }: { kind?: SaveKind; id: string; name: string; round?: boolean; className?: string }) {
  const on = await isSaved(kind, id);
  return (
    <form action="/api/wishlist" method="post" className={`save-form${round ? " heart-form" : ""}`} data-save={`${kind}:${id}`} data-name={name}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="want" value={on ? "0" : "1"} />
      <button type="submit" className={className ?? (round ? "heart" : undefined)} aria-pressed={on} aria-label={`Save ${name}`}><Icon name="heart" />{!round && <span className="save-word">{on ? "Saved" : "Save"}</span>}</button>
    </form>
  );
}
