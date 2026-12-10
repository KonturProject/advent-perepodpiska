/** Масштаб и сдвиг, чтобы сцена w×h целиком вписалась в окно vw×vh по центру. */
export function fitScale(vw: number, vh: number, w = 1536, h = 1024): { k: number; x: number; y: number } {
  const k = Math.min(vw / w, vh / h);
  return { k, x: (vw - w * k) / 2, y: (vh - h * k) / 2 };
}
