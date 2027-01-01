// Runs in the person's own browser: opens the picture they chose, draws it smaller, and sends only the small, clean copies.
import { createClient } from "./supabase/browser";
import { cleanJpeg, fit, pictureName, smallerWidths, tooBig } from "./picture.ts";

type Copy = { width?: number; blob: Blob };
type Options = { /** longest side in pixels */ max?: number; /** the smallest longest side we accept */ minPx?: number; /** also make the phone-sized copies */ copies?: boolean };

/** Thrown with a message written for the person uploading. */
export class PictureError extends Error {}

function draw(from: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = w; c.height = h;
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); // a see-through background would turn black
  g.imageSmoothingQuality = "high";
  g.drawImage(from, 0, 0, w, h);
  return c;
}

/** Saves as a JPEG, a little softer if the picture is very detailed, with nothing hidden inside. */
async function save(c: HTMLCanvasElement): Promise<Blob> {
  const aim = (c.width * c.height) / 5 + 10_000;
  let blob: Blob | null = null;
  for (const quality of [0.82, 0.74, 0.66]) {
    blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", quality));
    if (!blob || blob.size <= aim) break;
  }
  if (!blob) throw new Error("could not save the picture");
  return new Blob([cleanJpeg(new Uint8Array(await blob.arrayBuffer()))], { type: "image/jpeg" });
}

export async function shrinkPicture(file: File, { max = 1600, minPx = 0, copies = true }: Options = {}): Promise<{ w: number; h: number; files: Copy[] }> {
  const big = tooBig(file.name, file.size);
  if (big) throw new PictureError(big);
  const src = URL.createObjectURL(file), img = new Image();
  try {
    img.src = src;
    await img.decode().catch(() => { throw new PictureError(`We couldn’t open ${file.name}. Save it as a JPG and try again.`); });
    const long = Math.max(img.naturalWidth, img.naturalHeight);
    if (!long) throw new PictureError(`We couldn’t open ${file.name}. Save it as a JPG and try again.`);
    if (long < minPx) throw new PictureError(`${file.name} is too small. It needs to be at least ${minPx} pixels on its longest side.`);
    const [w, h] = fit(img.naturalWidth, img.naturalHeight, max), full = draw(img, w, h);
    const files: Copy[] = [{ blob: await save(full) }];
    if (copies) for (const width of smallerWidths(w)) files.push({ width, blob: await save(draw(full, width, Math.max(1, Math.round((h * width) / w)))) });
    return { w, h, files };
  } finally { URL.revokeObjectURL(src); }
}

/** Shrinks a picture, uploads every copy, and returns the public address of the largest. */
export async function uploadPicture(bucket: string, folder: string, file: File, options?: Options): Promise<string> {
  const { w, h, files } = await shrinkPicture(file, options), id = crypto.randomUUID(), store = createClient().storage.from(bucket);
  const path = (width?: number) => `${folder}/${pictureName(id, w, h, width)}`;
  // The name is never used again, so browsers may keep the file for a year.
  const sent = await Promise.all(files.map((f) => store.upload(path(f.width), f.blob, { contentType: "image/jpeg", cacheControl: "31536000" })));
  if (sent.some((x) => x.error)) throw new PictureError(`${file.name} didn’t upload. Please try again.`);
  return store.getPublicUrl(path()).data.publicUrl;
}
