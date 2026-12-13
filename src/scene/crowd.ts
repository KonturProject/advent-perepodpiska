/** Руководители групп гуляют по снегу перед домом: каждый на своём отрезке дорожки, вприпрыжку, разворачиваясь на краях.
 *  Только CSS-анимации transform (scene.css, .walker*); при prefers-reduced-motion стоят на месте. Щелчки проходят сквозь них. */

/** Фигурка из geometry.json: картинка и размер в сцене при масштабе 1 (все одного роста). */
export type Figure = { src: string; w: number; h: number };

/** Дорожки на снегу, от дальней к ближней: низ ног, масштаб, крайние x. Ящик стоит с x ≈ 1225, его низ — y 852,
 *  поэтому к нему никто не подходит; окна нижнего этажа кончаются на y ≈ 745, снеговик — слева до x ≈ 326.
 *  Дорожки жмутся к дому: внизу экрана в демо висит плашка (на ноутбуке 1366×768 она закрывает сцену ниже y ≈ 950). */
export const LANES = [
  { bottom: 862, scale: 0.86, x0: 350, x1: 1212 },
  { bottom: 892, scale: 1, x0: 290, x1: 1212 },
  { bottom: 922, scale: 1.12, x0: 200, x1: 1212 },
] as const;

/** Какая фигурка на какой дорожке: ближняя, средняя, дальняя по кругу (ближняя длиннее — на ней больше народу). */
const LANE_ORDER = [2, 1, 0] as const;
/** Доля пути туда (и обратно); остальное — передышка на краях. */
const WALK = 0.42;
const OVERLAP = 0.15;

export type Walker = {
  src: string;
  lane: number;
  /** Левый край фигурки в крайних точках пути. */
  x0: number;
  x1: number;
  bottom: number;
  w: number;
  h: number;
  z: number;
  /** Полный круг туда-обратно, с; сдвиг фазы (отрицательный), с. */
  dur: number;
  delay: number;
  /** Один прыжок, мс; высота прыжка в единицах сцены. */
  hopMs: number;
  hop: number;
};

export function planWalkers(figures: readonly Figure[]): Walker[] {
  const lanes = figures.map((_, i) => LANE_ORDER[i % LANE_ORDER.length]);
  return figures.map((f, i) => {
    const laneIndex = lanes[i];
    const lane = LANES[laneIndex];
    const mates = lanes.filter((l) => l === laneIndex).length;
    const k = lanes.slice(0, i).filter((l) => l === laneIndex).length;
    const w = f.w * lane.scale;
    const h = f.h * lane.scale;
    const seg = (lane.x1 - lane.x0) / mates;
    const x0 = Math.max(lane.x0, lane.x0 + k * seg - seg * OVERLAP);
    const x1 = Math.min(lane.x1 - w, lane.x0 + (k + 1) * seg + seg * OVERLAP - w);
    const speed = 30 + ((i * 7) % 13); // единиц сцены в секунду
    const dur = (x1 - x0) / speed / WALK;
    return {
      src: f.src, lane: laneIndex, x0, x1, bottom: lane.bottom, w, h, z: laneIndex * 10 + k,
      dur: Math.round(dur * 10) / 10,
      delay: -Math.round((i * 2.3 + 0.7) * 10) / 10,
      hopMs: 420 + ((i * 53) % 200),
      hop: 9 + (i % 4) * 2,
    };
  });
}

/** Слой с фигурками поверх снеговика и ящика (под ближним снегом). Нет фигурок — нет и слоя. */
export function mountCrowd(parent: HTMLElement, figures: readonly Figure[], assetUrl: (name: string) => string): HTMLElement | null {
  if (!figures.length) return null;
  const crowd = document.createElement('div');
  crowd.className = 'crowd';
  crowd.setAttribute('aria-hidden', 'true');
  for (const [i, w] of planWalkers(figures).entries()) {
    const walker = document.createElement('div');
    walker.className = 'walker';
    Object.assign(walker.style, {
      left: `${w.x0}px`, top: `${w.bottom - w.h}px`, width: `${w.w}px`, height: `${w.h}px`, zIndex: String(w.z),
      animationDuration: `${w.dur}s`, animationDelay: `${w.delay}s`,
    });
    walker.style.setProperty('--dx', `${w.x1 - w.x0}px`);
    const face = document.createElement('div');
    face.className = 'walker__face';
    Object.assign(face.style, { animationDuration: `${w.dur}s`, animationDelay: `${w.delay}s` });
    const shadow = document.createElement('span');
    shadow.className = 'walker__shadow';
    const body = document.createElement('img');
    body.className = 'walker__body';
    body.src = assetUrl(w.src);
    body.alt = '';
    body.draggable = false;
    body.decoding = 'async';
    Object.assign(body.style, { animationDuration: `${w.hopMs}ms`, animationDelay: `${-((i * 137) % w.hopMs)}ms` });
    body.style.setProperty('--hop', `${w.hop}px`);
    face.append(shadow, body);
    walker.append(face);
    crowd.append(walker);
  }
  parent.append(crowd);
  return crowd;
}
