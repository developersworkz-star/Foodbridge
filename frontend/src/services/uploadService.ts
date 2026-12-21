/**
 * Image pipeline for the free Spark plan: Firebase Storage needs the paid Blaze plan, so photos are
 * compressed in the browser and stored in Firestore (thumbnail inside the listing, full image in a
 * subcollection). To move to Cloud Storage later, replace prepareImage's return values with download URLs.
 */
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

export interface PreparedImage { thumb: string; full: string }

function encode(bitmap: ImageBitmap, maxSide: number, maxBytes: number): string {
  let side = maxSide;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser can't process images.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [0.78, 0.68, 0.58, 0.48, 0.38]) {
      let url = canvas.toDataURL("image/webp", q);
      if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", q); // Safari fallback
      if ((url.length * 3) / 4 <= maxBytes) return url;
    }
    side = Math.round(side * 0.8);
  }
  throw new Error("This photo is too detailed to compress. Try a different one.");
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file (JPG, PNG or WebP).");
  if (file.size > MAX_INPUT_BYTES) throw new Error("That image is over 15 MB. Choose a smaller one.");
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error("Couldn't read that image. Try another file."); }
  try { return { full: encode(bitmap, 800, 150_000), thumb: encode(bitmap, 320, 30_000) }; }
  finally { bitmap.close(); }
}
