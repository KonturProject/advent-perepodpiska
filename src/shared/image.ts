/** Браузер не смог прочесть картинку (HEIC, битый файл, не картинка). */
export class ImageReadError extends Error {
  constructor() {
    super('image_read');
    this.name = 'ImageReadError';
  }
}

/** Ужимает картинку до maxSide по большей стороне и отдаёт data URL.
 *  Если браузер не умеет нужный формат (Safari и webp), — JPEG на белом фоне. */
export async function compressImage(
  file: Blob,
  o: { maxSide: number; type: 'image/webp' | 'image/jpeg'; quality: number; decode?: (b: Blob) => Promise<ImageBitmap> },
): Promise<string> {
  const decode = o.decode ?? ((b: Blob) => createImageBitmap(b));
  let bitmap: ImageBitmap;
  try {
    bitmap = await decode(file);
  } catch {
    throw new ImageReadError();
  }
  try {
    if (!bitmap.width || !bitmap.height) throw new ImageReadError();
    const k = Math.min(1, o.maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * k));
    const h = Math.max(1, Math.round(bitmap.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageReadError();
    if (o.type === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect?.(0, 0, w, h);
    }
    ctx.drawImage(bitmap, 0, 0, w, h);
    let url = canvas.toDataURL(o.type, o.quality);
    if (!url.startsWith(`data:${o.type}`)) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect?.(0, 0, w, h);
      url = canvas.toDataURL('image/jpeg', o.quality);
    }
    return url;
  } finally {
    bitmap.close?.();
  }
}
