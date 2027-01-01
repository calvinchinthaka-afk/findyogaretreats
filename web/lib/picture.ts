// What an uploaded picture becomes: small JPEGs with nothing hidden inside. The browser does the work (lib/upload-picture.ts).
export const MAX_MB = 10;
/** Said at every upload. Staff check the same points: lib/moderator-rules.ts. */
export const PICTURE_RULE = `No logos, watermarks, text, QR codes or contact details. Ask anyone in the picture first. Up to ${MAX_MB} MB each.`;
export const PICTURE_CARE = "We make them smaller for you and remove hidden details, such as where they were taken.";

/** Why a file is too big to use, or nothing if it is fine. */
export function tooBig(name: string, bytes: number, what = "photos"): string {
  const mb = bytes / 1024 / 1024;
  if (mb <= MAX_MB) return "";
  const size = mb.toFixed(1).replace(/\.0$/, "");
  return `${name} is ${size === String(MAX_MB) ? `just over ${MAX_MB} MB` : `${size} MB`}, and ${what} can be up to ${MAX_MB} MB. Please make it smaller, then upload it again.`;
}

/** Width and height that fit inside a square of `max` pixels. Small pictures stay as they are. */
export function fit(w: number, h: number, max: number): [number, number] {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** Widths of the smaller copies kept beside a picture, so a phone never downloads the big one. */
export const smallerWidths = (w: number): number[] => [480, 960].filter((x) => x * 1.3 <= w);

/** The name carries the size, so a page can list every copy from the one address we save. */
export const pictureName = (id: string, w: number, h: number, width?: number): string => `${id}_${w}x${h}${width ? `-${width}` : ""}.jpg`;

/** Cuts out everything a JPEG can hide: place, date, camera, owner, captions. Keeps only what is needed to draw it. */
export function cleanJpeg(b: Uint8Array): Uint8Array<ArrayBuffer> {
  const bad = () => new Error("not a JPEG");
  if (b[0] !== 0xff || b[1] !== 0xd8) throw bad();
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  for (let i = 2; ; ) {
    const marker = b[i + 1], end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (b[i] !== 0xff || !(end <= b.length)) throw bad();
    if (marker === 0xda) { keep.push(b.subarray(i)); break; } // the picture itself: the rest of the file
    // 0xe1 to 0xef and 0xfe hold notes. 0xee says how the colours are stored, so it stays.
    if (!((marker > 0xe0 && marker <= 0xef && marker !== 0xee) || marker === 0xfe)) keep.push(b.subarray(i, end));
    i = end;
  }
  const out = new Uint8Array(keep.reduce((n, k) => n + k.length, 0));
  let at = 0;
  for (const k of keep) { out.set(k, at); at += k.length; }
  return out;
}
