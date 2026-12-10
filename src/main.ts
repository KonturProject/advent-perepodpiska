import '@fontsource/ruslan-display';
import '@fontsource/marck-script';
import '@fontsource-variable/nunito';
import './styles/scene.css';
import { mountScene, showBubble } from './scene/scene';
import geometry from './scene/geometry.json';

/** Пока форма ящика не готова (Task 12), ящик только обещает. */
const MAILBOX_READY = false;

const app = document.getElementById('app') as HTMLElement;
const scene = mountScene(app);

scene.mailbox.addEventListener('click', () => {
  if (!MAILBOX_READY) {
    const m = geometry.mailbox;
    showBubble(scene.layer, m.x + m.w / 2, m.y - 10, 'Скоро здесь можно будет отправлять задания');
  }
});
