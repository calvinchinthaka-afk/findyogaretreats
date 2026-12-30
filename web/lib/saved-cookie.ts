// Things people save before they sign in are kept in one small cookie: "r.<id>~t.<id>~a.<id>".
export type SaveKind = "retreat" | "teacher" | "article";
export const SAVE_KINDS: SaveKind[] = ["retreat", "teacher", "article"];
export const SAVED_COOKIE = "fyr_saved", SAVED_DAYS = 180, MAX_SAVED = 40;
export type SavedItem = { kind: SaveKind; id: string };

const LETTER: Record<SaveKind, string> = { retreat: "r", teacher: "t", article: "a" };
export const isId = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
export const isKind = (x: unknown): x is SaveKind => SAVE_KINDS.includes(x as SaveKind);

export function readSaved(value: string | undefined | null): SavedItem[] {
  const seen = new Set<string>();
  return (value ?? "").split("~").flatMap((part) => {
    const kind = SAVE_KINDS.find((k) => LETTER[k] === part[0]), id = part.slice(2);
    if (!kind || part[1] !== "." || !isId(id) || seen.has(part)) return [];
    seen.add(part);
    return [{ kind, id }];
  }).slice(-MAX_SAVED);
}
export const writeSaved = (items: SavedItem[]) => items.slice(-MAX_SAVED).map((x) => `${LETTER[x.kind]}.${x.id}`).join("~");

/** Adds or removes one thing. The newest is last, and the oldest drops off when the cookie is full. */
export function changeSaved(items: SavedItem[], item: SavedItem, on: boolean): SavedItem[] {
  const rest = items.filter((x) => x.kind !== item.kind || x.id !== item.id);
  return (on ? [...rest, item] : rest).slice(-MAX_SAVED);
}
