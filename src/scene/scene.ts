import geometry from './geometry.json';
import { fitScale } from './fit';
import { mountCrowd, type Figure } from './crowd';

export { fitScale };

/** Картинки лежат в public/assets и копируются как есть; base './' — путь от страницы. */
export const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

export type SceneHandle = {
  root: HTMLElement;
  /** Слой под фасадом: интерьеры окон и картинки дня (видны сквозь проёмы). */
  under: HTMLElement;
  /** Слой над фасадом: ставни, номера, кнопки окон. */
  layer: HTMLElement;
  /** Почтовый ящик (поведение — в mailbox.ts). */
  mailbox: HTMLButtonElement;
  /** Строка под заголовком («Первое окошко откроется…», «Календарь просыпается…»). */
  notice: HTMLElement;
  fit(): void;
  destroy(): void;
};

type Box = { x: number; y: number; w: number; h: number };

export function place(el: HTMLElement, b: Box): HTMLElement {
  el.style.left = `${b.x}px`;
  el.style.top = `${b.y}px`;
  el.style.width = `${b.w}px`;
  el.style.height = `${b.h}px`;
  return el;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  parent?.appendChild(node);
  return node;
}

function img(src: string, className: string, parent: HTMLElement, box?: Box): HTMLImageElement {
  const node = el('img', className, parent);
  node.src = src;
  node.alt = '';
  node.draggable = false;
  node.decoding = 'async';
  if (box) place(node, box);
  return node;
}

/** Облачко с текстом над точкой сцены; исчезает само через ms. */
export function showBubble(layer: HTMLElement, x: number, y: number, text: string, ms = 3200): void {
  layer.querySelectorAll('.bubble').forEach((b) => b.remove());
  const bubble = el('div', 'bubble', layer);
  bubble.textContent = text;
  bubble.style.left = `${x}px`;
  bubble.style.top = `${y}px`;
  setTimeout(() => bubble.classList.add('bubble--out'), ms);
  setTimeout(() => bubble.remove(), ms + 400);
}

export function mountScene(host: HTMLElement): SceneHandle {
  const root = el('div', 'stage', host);
  // Полный адрес: url() внутри CSS-переменной браузер считает от файла стилей, а не от страницы.
  root.style.setProperty('--bg', `url("${new URL(asset('bg.webp'), document.baseURI).href}")`);
  const scene = el('div', 'scene', root);
  img(asset('bg.webp'), 'scene__bg', scene, { x: 0, y: 0, w: geometry.scene.w, h: geometry.scene.h });

  // Падающий снег — два слоя, тянутся вниз бесконечно (только transform).
  el('div', 'snow snow--far', scene);

  // Дым из трубы — четыре клуба со сдвигом по фазе.
  const smoke = el('div', 'smoke', scene);
  smoke.style.left = `${geometry.chimney.x}px`;
  smoke.style.top = `${geometry.chimney.y}px`;
  for (let i = 0; i < 4; i++) el('span', 'smoke__puff', smoke).style.animationDelay = `${-i * 1.8}s`;

  // Тень под домом и сам дом; интерьеры окон — между ними.
  const h = geometry.house;
  const shadow = el('div', 'house-shadow', scene);
  place(shadow, { x: h.x - 30, y: h.y + h.h - 40, w: h.w + 60, h: 80 });
  const under = el('div', 'scene__under', scene);
  img(asset('house.webp'), 'house', scene, h);
  const sign = place(el('div', 'sign', scene), geometry.sign);
  sign.textContent = '‹ переподписка ›';
  const layer = el('div', 'scene__layer', scene);

  // Снеговик дышит, опора у основания.
  img(asset('snowman.webp'), 'snowman', scene, geometry.snowman);

  // Почтовый ящик с флажком.
  const m = geometry.mailbox;
  const mailbox = place(el('button', 'mailbox', scene), m) as HTMLButtonElement;
  mailbox.type = 'button';
  mailbox.setAttribute('aria-label', 'Почтовый ящик');
  img(asset('mailbox.webp'), 'mailbox__box', mailbox, { x: 0, y: 0, w: m.w, h: m.h });
  const flag = img(asset('mailbox-flag.webp'), 'mailbox__flag', mailbox, { x: m.flag.x - m.x, y: m.flag.y - m.y, w: m.flag.w, h: m.flag.h });
  flag.style.transformOrigin = `${m.flag.pivotX}px ${m.flag.pivotY}px`;

  // Руководители групп гуляют перед домом (фигурки появляются в geometry.json после «нравится» владельца).
  mountCrowd(scene, (geometry as { leaders?: Figure[] }).leaders ?? [], asset);

  el('div', 'snow snow--near', scene);

  const title = el('h1', 'title', scene);
  el('span', 'title__main', title).textContent = 'Новогодний движ';
  el('span', 'title__sub', title).textContent = 'в переподписке';
  const notice = el('p', 'notice', scene);

  const fit = () => {
    const { k, x, y } = fitScale(root.clientWidth || window.innerWidth, root.clientHeight || window.innerHeight, geometry.scene.w, geometry.scene.h);
    scene.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  };
  fit();
  window.addEventListener('resize', fit);

  return {
    root, under, layer, mailbox, notice, fit,
    destroy: () => {
      window.removeEventListener('resize', fit);
      root.remove();
    },
  };
}
