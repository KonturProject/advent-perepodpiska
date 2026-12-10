import '@fontsource/ruslan-display';
import '@fontsource/marck-script';
import '@fontsource-variable/nunito';
import '../styles/scene.css';
import '../styles/admin.css';
import { api as liveApi, type Api } from '../shared/api';
import { errorText } from './errors';
import { mountDays } from './days';
import { mountAnswers } from './answers';

/** `admin.html?demo` — демо-админка поверх выдуманных праздников (src/shared/demo.ts). */
const DEMO = new URLSearchParams(location.search).has('demo');
/** У демо свой ключ: выдуманный PIN не должен мешать входу в настоящую админку. */
const PIN_KEY = DEMO ? 'advent.demo.pin' : 'advent.pin';
let api: Api = liveApi;

function readPin(): string {
  try {
    return sessionStorage.getItem(PIN_KEY) ?? '';
  } catch {
    return '';
  }
}
function writePin(pin: string | null) {
  try {
    if (pin) sessionStorage.setItem(PIN_KEY, pin);
    else sessionStorage.removeItem(PIN_KEY);
  } catch {
    // приватный режим — PIN живёт только в памяти
  }
}

const app = document.getElementById('app') as HTMLElement;
let pin = readPin();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent.appendChild(node);
  return node;
}

function showLogin(message = '') {
  app.replaceChildren();
  const box = el('form', 'login', app);
  el('div', 'login__icon', box, '🎄');
  el('h1', 'login__title', box, 'Админка календаря');
  el('p', 'login__sub', box, 'Новогодний движ в переподписке');
  if (DEMO) el('p', 'login__demo', box, 'Демо: подойдёт любой PIN');
  const input = el('input', 'input', box);
  input.type = 'password';
  input.autocomplete = 'current-password';
  input.inputMode = 'numeric';
  input.placeholder = 'PIN';
  input.setAttribute('aria-label', 'PIN');
  const btn = el('button', 'btn btn--primary', box, 'Войти');
  btn.type = 'submit';
  const status = el('p', message ? 'status status--error' : 'status', box, message);
  input.focus();
  box.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = input.value.trim();
    if (!value || btn.disabled) return;
    btn.disabled = true;
    status.className = 'status';
    status.textContent = 'Проверяю…';
    try {
      await api.login(value);
      pin = value;
      writePin(pin);
      showShell();
    } catch (err) {
      status.className = 'status status--error';
      status.textContent = errorText(err);
      btn.disabled = false;
      input.select();
    }
  });
}

function authLost() {
  pin = '';
  writePin(null);
  showLogin('PIN не подошёл — войдите снова.');
}

function showShell() {
  app.replaceChildren();
  const header = el('header', 'admin-head', app);
  const brand = el('div', 'admin-head__brand', header);
  el('span', 'admin-head__title', brand, 'Новогодний движ');
  el('span', 'admin-head__sub', brand, 'админка календаря');
  const nav = el('nav', 'tabs', header);
  const daysTab = el('button', 'tabs__item tabs__item--on', nav, 'Дни');
  daysTab.type = 'button';
  const answersTab = el('button', 'tabs__item', nav, 'Ответы');
  answersTab.type = 'button';
  const open = el('a', 'tabs__link', header, 'Открыть календарь ↗');
  open.href = `./${location.search}`;
  open.target = '_blank';
  open.rel = 'noopener';
  const logout = el('button', 'btn btn--ghost', header, 'Выйти');
  logout.type = 'button';
  logout.addEventListener('click', () => {
    pin = '';
    writePin(null);
    showLogin();
  });
  const main = el('main', 'admin-main', app);
  const days = mountDays(main, { pin: () => pin, authLost, api });
  const answers = mountAnswers(main, { pin: () => pin, authLost, titleOf: days.titleOf, api });
  answers.root.hidden = true;
  let answersLoaded = false;
  const show = (tab: 'days' | 'answers') => {
    days.root.hidden = tab !== 'days';
    answers.root.hidden = tab !== 'answers';
    daysTab.classList.toggle('tabs__item--on', tab === 'days');
    answersTab.classList.toggle('tabs__item--on', tab === 'answers');
    if (tab === 'answers' && !answersLoaded) {
      answersLoaded = true;
      void answers.reload();
    }
  };
  daysTab.addEventListener('click', () => show('days'));
  answersTab.addEventListener('click', () => show('answers'));
  days.reload();
}

async function start() {
  if (DEMO) {
    const demo = await import('../shared/demo');
    let storage: Storage;
    try {
      storage = window.localStorage;
    } catch {
      storage = (await import('../scene/seen')).memoryStorage();
    }
    api = demo.createDemoApi({ today: demo.demoToday(location.search), storage });
    (await import('../scene/demo-bar')).mountDemoBar(demo, { page: 'admin' });
  }
  if (pin) showShell();
  else showLogin();
}

start();
