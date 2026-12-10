/**
 * Сервер адвент-календаря «Новогодний движ в переподписке»: Google Apps Script + Google Таблица + папка на Диске.
 * «Сегодня» считается по Москве. Содержимое закрытых дней (название, эмодзи, картинка, текст, задание) наружу не уходит.
 * GET: ?action=calendar | ?action=image&date=. POST: JSON как text/plain, админ-действия — с PIN в теле.
 * Ответ: { ok: true, … } или { ok: false, error: 'invalid_pin' | 'bad_request' | 'locked' | 'not_found' | 'task_closed'
 * | 'too_large' | 'title_required' | 'server_error' }. Развёртывание — apps-script/README.md, тесты — apps-script/test/.
 */

const TIME_ZONE = 'Europe/Moscow';
/** Будние дни календаря; копия src/shared/days.ts (сверяется тестом). */
const DAYS = [
  '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18',
  '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25',
  '2026-12-28', '2026-12-29',
];
const BRANCHES = ['Калуга', 'Нижний Новгород'];
const LIMITS = { title: 80, emoji: 16, text: 4000, taskText: 1000, name: 80, group: 40, answerText: 2000 };
/** Картинка дня (уже сжатая страницей): типы и предел длины data URL. */
const DAY_IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'];
const DAY_IMAGE_MAX = 250000;
/** CacheService хранит значение до 100 КБ; картинку дня держим там 6 часов. */
const CACHE_VALUE_MAX = 100000;
const CACHE_SEC = 21600;
/** Письмо в ящик: фото уже сжаты страницей в JPEG; миниатюра живёт в ячейке листа (предел ячейки — 50 000 знаков). */
const PHOTOS_MAX = 3;
const PHOTO_FULL_MAX = 1500000;
const PHOTO_THUMB_MAX = 45000;
const SUBMIT_BODY_MAX = 5000000;

/** Листы и колонки; первая строка — заголовок. Все ячейки текстовые ('@'), иначе «2026-12-14» станет датой. */
const SHEETS = {
  Days: ['date', 'title', 'emoji', 'imageId', 'imageVersion', 'text', 'taskOn', 'taskText', 'updatedAt'],
  Answers: ['id', 'at', 'date', 'name', 'branch', 'group', 'text', 'photoIds', 'thumb1', 'thumb2', 'thumb3', 'hidden'],
};

// ---------------------------------------------------------------- общие помощники

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const result = fn();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

function props_() {
  return PropertiesService.getScriptProperties();
}

function calendarDays_() {
  return DAYS.slice();
}

function today_() {
  return Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd');
}

function nowIso_() {
  return Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd'T'HH:mm:ss'+03:00'");
}

/** Окно доступно, когда его день наступил по Москве и у дня есть название. */
function isAvailable_(date, today, filled) {
  return Boolean(filled) && date <= today;
}

/** Строка из тела запроса: обрезана по краям, не длиннее max; иначе bad_request. */
function str_(value, max) {
  if (typeof value !== 'string') throw fail_('bad_request');
  const s = value.trim();
  if (s.length > max) throw fail_('bad_request');
  return s;
}

// ---------------------------------------------------------------- таблица

let spreadsheetMemo_ = null;

function spreadsheet_() {
  if (!spreadsheetMemo_) spreadsheetMemo_ = SpreadsheetApp.openById(props_().getProperty('SPREADSHEET_ID'));
  return spreadsheetMemo_;
}

function sheetFor_(name) {
  const ss = spreadsheet_();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    const header = SHEETS[name];
    sheet.getRange(1, 1, 1, header.length).setNumberFormat('@').setValues([header]);
    sheet.getRange(1, 1, 1, header.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** Строки данных листа (без заголовка), все значения — строки. */
function readRows_(name) {
  const sheet = spreadsheet_().getSheetByName(name);
  if (!sheet) return [];
  const last = sheet.getLastRow();
  if (last < 2) return [];
  return sheet.getRange(2, 1, last - 1, SHEETS[name].length).getValues().map(function (row) {
    return row.map(function (v) { return v === null || v === undefined ? '' : String(v); });
  });
}

function writeRow_(name, rowIndex, values) {
  const sheet = sheetFor_(name);
  if (rowIndex > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), rowIndex - sheet.getMaxRows());
  sheet.getRange(rowIndex, 1, 1, values.length).setNumberFormat('@').setValues([values]);
}

// ---------------------------------------------------------------- дни

function emptyDay_(date) {
  return { date: date, title: '', emoji: '', imageId: '', imageVersion: '', text: '', taskOn: false, taskText: '', updatedAt: '', row: 0 };
}

/** Все 12 дней по порядку; строки листа сопоставляются по дате, недостающие дни пустые. */
function readDays_() {
  const byDate = {};
  readRows_('Days').forEach(function (r, i) {
    byDate[r[0]] = {
      date: r[0], title: r[1], emoji: r[2], imageId: r[3], imageVersion: r[4], text: r[5],
      taskOn: r[6] === 'true', taskText: r[7], updatedAt: r[8], row: i + 2,
    };
  });
  return DAYS.map(function (date) { return byDate[date] || emptyDay_(date); });
}

function findDay_(date) {
  if (DAYS.indexOf(date) < 0) throw fail_('bad_request');
  return readDays_().filter(function (d) { return d.date === date; })[0];
}

function writeDay_(d) {
  let row = d.row;
  if (!row) row = Math.max(2, sheetFor_('Days').getLastRow() + 1);
  writeRow_('Days', row, [d.date, d.title, d.emoji, d.imageId, d.imageVersion, d.text, d.taskOn ? 'true' : 'false', d.taskText, d.updatedAt]);
  d.row = row;
}

function publicDay_(d, today) {
  if (!isAvailable_(d.date, today, d.title)) return { date: d.date, state: 'locked' };
  return {
    date: d.date,
    state: 'open',
    title: d.title,
    emoji: d.emoji,
    image: d.imageId ? d.imageVersion : null,
    text: d.text,
    task: d.taskOn && d.taskText ? d.taskText : null,
  };
}

function adminDay_(d, today) {
  return {
    date: d.date, title: d.title, emoji: d.emoji, text: d.text, taskOn: d.taskOn, taskText: d.taskText,
    image: d.imageId ? d.imageVersion : null, updatedAt: d.updatedAt, open: isAvailable_(d.date, today, d.title),
  };
}

function calendarGet_() {
  const today = today_();
  return { ok: true, today: today, now: nowIso_(), days: readDays_().map(function (d) { return publicDay_(d, today); }) };
}

function adminDaysAction_() {
  const today = today_();
  return { ok: true, today: today, days: readDays_().map(function (d) { return adminDay_(d, today); }) };
}

function saveDayAction_(body) {
  const title = str_(body.title, LIMITS.title);
  const emoji = str_(body.emoji, LIMITS.emoji);
  const text = str_(body.text, LIMITS.text);
  const taskText = str_(body.taskText, LIMITS.taskText);
  if (typeof body.taskOn !== 'boolean') throw fail_('bad_request');
  return withLock_(function () {
    const today = today_();
    const d = findDay_(body.date);
    if (!title && isAvailable_(d.date, today, d.title)) throw fail_('title_required');
    d.title = title;
    d.emoji = emoji;
    d.text = text;
    d.taskOn = body.taskOn;
    d.taskText = taskText;
    d.updatedAt = nowIso_();
    writeDay_(d);
    return { ok: true, day: adminDay_(d, today) };
  });
}

// ---------------------------------------------------------------- картинки на Диске

/** data URL → { type, bytes }; длиннее max — too_large, не тот тип или не base64 — bad_request. */
function parseDataUrl_(value, max, types) {
  if (typeof value !== 'string') throw fail_('bad_request');
  if (value.length > max) throw fail_('too_large');
  const m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!m || types.indexOf(m[1]) < 0) throw fail_('bad_request');
  let bytes;
  try {
    bytes = Utilities.base64Decode(m[2]);
  } catch (err) {
    throw fail_('bad_request');
  }
  return { type: m[1], bytes: bytes };
}

function folder_() {
  return DriveApp.getFolderById(props_().getProperty('FOLDER_ID'));
}

function answersFolder_() {
  const root = folder_();
  const it = root.getFoldersByName('answers');
  return it.hasNext() ? it.next() : root.createFolder('answers');
}

const EXTENSIONS = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

function saveFile_(folder, parsed, name) {
  const blob = Utilities.newBlob(parsed.bytes, parsed.type, name + '.' + EXTENSIONS[parsed.type]);
  return folder.createFile(blob).getId();
}

function trashFile_(fileId) {
  if (!fileId) return;
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (err) {
    console.error('Не удалось убрать файл ' + fileId + ': ' + err);
  }
}

function fileDataUrl_(fileId) {
  const blob = DriveApp.getFileById(fileId).getBlob();
  return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
}

/** Картинка дня с кэшем по версии: новая загрузка меняет версию, старый ключ просто истекает. */
function dayImageDataUrl_(d) {
  const cache = CacheService.getScriptCache();
  const key = 'img:' + d.date + ':' + d.imageVersion;
  const hit = cache.get(key);
  if (hit) return hit;
  const value = fileDataUrl_(d.imageId);
  if (value.length < CACHE_VALUE_MAX) {
    try {
      cache.put(key, value, CACHE_SEC);
    } catch (err) {
      console.error('Кэш картинки: ' + err);
    }
  }
  return value;
}

function imageGet_(params) {
  const d = findDay_(params.date);
  if (!isAvailable_(d.date, today_(), d.title)) throw fail_('locked');
  if (!d.imageId) throw fail_('not_found');
  return { ok: true, dataUrl: dayImageDataUrl_(d) };
}

function setDayImageAction_(body) {
  const parsed = body.dataUrl === null ? null : parseDataUrl_(body.dataUrl, DAY_IMAGE_MAX, DAY_IMAGE_TYPES);
  return withLock_(function () {
    const d = findDay_(body.date);
    trashFile_(d.imageId);
    if (parsed) {
      d.imageVersion = String(Date.now());
      d.imageId = saveFile_(folder_(), parsed, 'day-' + d.date + '-' + d.imageVersion);
    } else {
      d.imageId = '';
      d.imageVersion = '';
    }
    d.updatedAt = nowIso_();
    writeDay_(d);
    return { ok: true, day: adminDay_(d, today_()) };
  });
}

function adminImageAction_(body) {
  const d = findDay_(body.date);
  if (!d.imageId) throw fail_('not_found');
  return { ok: true, dataUrl: dayImageDataUrl_(d) };
}

// ---------------------------------------------------------------- почтовый ящик

function readAnswers_() {
  return readRows_('Answers').map(function (r, i) {
    let photoIds = [];
    try {
      photoIds = JSON.parse(r[7] || '[]');
    } catch (err) {
      photoIds = [];
    }
    return {
      id: r[0], at: r[1], date: r[2], name: r[3], branch: r[4], group: r[5], text: r[6],
      photoIds: photoIds, thumbs: [r[8], r[9], r[10]].filter(Boolean), hidden: r[11] === 'true', row: i + 2,
    };
  });
}

function publicAnswer_(a) {
  return { id: a.id, at: a.at, date: a.date, name: a.name, branch: a.branch, group: a.group, text: a.text, thumbs: a.thumbs, photoIds: a.photoIds, hidden: a.hidden };
}

function submitAction_(body, raw) {
  if (raw.length > SUBMIT_BODY_MAX) throw fail_('too_large');
  if (DAYS.indexOf(body.date) < 0) throw fail_('bad_request');
  const name = str_(body.name, LIMITS.name);
  const group = str_(body.group, LIMITS.group);
  const text = str_(body.text, LIMITS.answerText);
  if (name.length < 2 || !group || BRANCHES.indexOf(body.branch) < 0) throw fail_('bad_request');
  if (!Array.isArray(body.photos) || body.photos.length > PHOTOS_MAX) throw fail_('bad_request');
  const photos = body.photos.map(function (p) {
    if (!p || typeof p !== 'object') throw fail_('bad_request');
    const full = parseDataUrl_(p.full, PHOTO_FULL_MAX, ['image/jpeg']);
    parseDataUrl_(p.thumb, PHOTO_THUMB_MAX, ['image/jpeg']); // только проверка: миниатюра хранится строкой в ячейке
    return { full: full, thumb: p.thumb };
  });
  if (!text && !photos.length) throw fail_('bad_request');
  const d = findDay_(body.date);
  if (!isAvailable_(d.date, today_(), d.title) || !d.taskOn || !d.taskText) throw fail_('task_closed');
  const id = Utilities.getUuid();
  const folder = photos.length ? answersFolder_() : null;
  const photoIds = photos.map(function (p, i) {
    return saveFile_(folder, p.full, 'answer-' + d.date + '-' + id + '-' + (i + 1));
  });
  return withLock_(function () {
    const sheet = sheetFor_('Answers');
    const row = Math.max(2, sheet.getLastRow() + 1);
    const thumbs = photos.map(function (p) { return p.thumb; });
    writeRow_('Answers', row, [id, nowIso_(), d.date, name, body.branch, group, text, JSON.stringify(photoIds), thumbs[0] || '', thumbs[1] || '', thumbs[2] || '', 'false']);
    return { ok: true, id: id };
  });
}

function answersAction_() {
  const list = readAnswers_();
  list.sort(function (a, b) {
    if (a.at !== b.at) return a.at < b.at ? 1 : -1;
    return b.row - a.row;
  });
  return { ok: true, answers: list.map(publicAnswer_) };
}

function answerPhotoAction_(body) {
  if (typeof body.id !== 'string' || !body.id) throw fail_('bad_request');
  const known = readAnswers_().some(function (a) { return a.photoIds.indexOf(body.id) >= 0; });
  if (!known) throw fail_('not_found');
  return { ok: true, dataUrl: fileDataUrl_(body.id) };
}

function hideAnswerAction_(body) {
  if (typeof body.hidden !== 'boolean' || typeof body.id !== 'string') throw fail_('bad_request');
  return withLock_(function () {
    const a = readAnswers_().filter(function (x) { return x.id === body.id; })[0];
    if (!a) throw fail_('not_found');
    sheetFor_('Answers').getRange(a.row, 12, 1, 1).setNumberFormat('@').setValues([[body.hidden ? 'true' : 'false']]);
    return { ok: true };
  });
}

// ---------------------------------------------------------------- PIN и разбор запросов

function checkPin_(pin) {
  const expected = props_().getProperty('ADMIN_PIN');
  return Boolean(expected) && typeof pin === 'string' && pin === String(expected).trim();
}

const ADMIN_ACTIONS = {
  login: function () { return { ok: true }; },
  adminDays: adminDaysAction_,
  saveDay: saveDayAction_,
  setDayImage: setDayImageAction_,
  adminImage: adminImageAction_,
  answers: answersAction_,
  answerPhoto: answerPhotoAction_,
  hideAnswer: hideAnswerAction_,
};

const PUBLIC_ACTIONS = {
  submit: submitAction_,
};

function handlePost_(e) {
  const raw = e && e.postData && typeof e.postData.contents === 'string' ? e.postData.contents : '';
  let body;
  try {
    body = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: 'bad_request' };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.action !== 'string') return { ok: false, error: 'bad_request' };
  const action = body.action;
  try {
    if (Object.prototype.hasOwnProperty.call(PUBLIC_ACTIONS, action)) return PUBLIC_ACTIONS[action](body, raw);
    if (!Object.prototype.hasOwnProperty.call(ADMIN_ACTIONS, action)) return { ok: false, error: 'bad_request' };
    if (!checkPin_(body.pin)) return { ok: false, error: 'invalid_pin' };
    return ADMIN_ACTIONS[action](body);
  } catch (err) {
    if (err && err.code) return { ok: false, error: err.code };
    throw err;
  }
}

function doPost(e) {
  spreadsheetMemo_ = null;
  try {
    return jsonResponse_(handlePost_(e));
  } catch (err) {
    console.error(String((err && err.stack) || err));
    return jsonResponse_({ ok: false, error: 'server_error' });
  }
}

const GET_ACTIONS = {
  calendar: calendarGet_,
  image: imageGet_,
};

function doGet(e) {
  spreadsheetMemo_ = null;
  try {
    const params = e && e.parameter ? e.parameter : {};
    const action = params.action || 'calendar';
    if (!Object.prototype.hasOwnProperty.call(GET_ACTIONS, action)) return jsonResponse_({ ok: false, error: 'bad_request' });
    return jsonResponse_(GET_ACTIONS[action](params));
  } catch (err) {
    if (err && err.code) return jsonResponse_({ ok: false, error: err.code });
    console.error(String((err && err.stack) || err));
    return jsonResponse_({ ok: false, error: 'server_error' });
  }
}

// ---------------------------------------------------------------- запуск вручную из редактора Apps Script

/** Один раз после указания SPREADSHEET_ID: листы с заголовками, 12 строк дней, папка для картинок на Диске. */
function setup() {
  Object.keys(SHEETS).forEach(sheetFor_);
  const existing = readDays_();
  existing.forEach(function (d) {
    if (!d.row) writeDay_(d);
  });
  const props = props_();
  if (!props.getProperty('FOLDER_ID')) {
    const folder = DriveApp.createFolder('Адвент-календарь — картинки');
    folder.createFolder('answers');
    props.setProperty('FOLDER_ID', folder.getId());
  }
}
