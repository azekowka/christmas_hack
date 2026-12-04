/**
 * Re-encodes an image to WebP in the browser before upload. Drawing to a
 * canvas also strips EXIF/GPS metadata.
 *  - square: centre-crop to size×size (avatars)
 *  - otherwise: fit inside size×size, keeping proportions (gift photos)
 */
export async function toWebp(file: File, { size, square = false }: { size: number; square?: boolean }): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const [w, h] = square ? [size, size] : [Math.round(bitmap.width * scale), Math.round(bitmap.height * scale)];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  if (square) ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, w, h);
  else ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob || blob.type !== "image/webp") throw new Error("webp");
  return blob;
}
