// @vitest-environment jsdom
import { test, expect, vi, afterEach } from 'vitest';
import { compressImage, ImageReadError } from './image';

afterEach(() => vi.restoreAllMocks());

function fakeCanvas() {
  const canvas = {
    width: 0,
    height: 0,
    drawn: null as null | unknown[],
    getContext: () => ({ drawImage: (...args: unknown[]) => { canvas.drawn = args; } }),
    toDataURL: (type: string, q: number) => `data:${type};q=${q};base64,AAAA`,
  };
  const real = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => (tag === 'canvas' ? canvas : real(tag))) as typeof document.createElement);
  return canvas;
}

const blob = new Blob(['x'], { type: 'image/heic' });

test('картинку, которую браузер не прочёл, — ImageReadError', async () => {
  fakeCanvas();
  await expect(compressImage(blob, { maxSide: 512, type: 'image/webp', quality: 0.85, decode: () => Promise.reject(new Error('bad')) }))
    .rejects.toBeInstanceOf(ImageReadError);
});

test('4000×3000 ужимается до 512×384 с сохранением пропорций', async () => {
  const canvas = fakeCanvas();
  const close = vi.fn();
  const bitmap = { width: 4000, height: 3000, close } as unknown as ImageBitmap;
  const url = await compressImage(blob, { maxSide: 512, type: 'image/webp', quality: 0.85, decode: async () => bitmap });
  expect([canvas.width, canvas.height]).toEqual([512, 384]);
  expect(canvas.drawn).toEqual([bitmap, 0, 0, 512, 384]);
  expect(url).toBe('data:image/webp;q=0.85;base64,AAAA');
  expect(close).toHaveBeenCalled();
});

test('маленькая картинка не растягивается', async () => {
  const canvas = fakeCanvas();
  await compressImage(blob, { maxSide: 512, type: 'image/jpeg', quality: 0.8, decode: async () => ({ width: 300, height: 200 }) as ImageBitmap });
  expect([canvas.width, canvas.height]).toEqual([300, 200]);
});

test('браузер не умеет webp (отдал png) — пробуем jpeg', async () => {
  const canvas = fakeCanvas();
  canvas.toDataURL = (type: string) => (type === 'image/webp' ? 'data:image/png;base64,BBBB' : 'data:image/jpeg;base64,CCCC');
  const url = await compressImage(blob, { maxSide: 512, type: 'image/webp', quality: 0.85, decode: async () => ({ width: 10, height: 10 }) as ImageBitmap });
  expect(url).toBe('data:image/jpeg;base64,CCCC');
});

test('JPEG рисуется на белом фоне: прозрачный PNG не станет чёрным', async () => {
  const canvas = fakeCanvas();
  const calls: string[] = [];
  canvas.getContext = () => ({
    set fillStyle(v: string) { calls.push(`fill:${v}`); },
    fillRect: () => calls.push('fillRect'),
    drawImage: () => calls.push('draw'),
  }) as never;
  await compressImage(blob, { maxSide: 512, type: 'image/jpeg', quality: 0.8, decode: async () => ({ width: 10, height: 10 }) as ImageBitmap });
  expect(calls).toEqual(['fill:#ffffff', 'fillRect', 'draw']);
});
