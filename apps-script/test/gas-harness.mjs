/**
 * Прогоняет настоящий apps-script/Code.gs в Node поверх подделок сервисов Google (SpreadsheetApp, DriveApp,
 * PropertiesService, CacheService, LockService, Utilities, ContentService): так сервер тестируется и поднимается
 * локально (tools/mock-backend.mjs) без таблицы и без публикации. Схема — из «Новогодней площади».
 *
 * Имитируется только то, что нужно Code.gs. Часовой пояс — Europe/Moscow (UTC+3, без перевода часов).
 * Подделка листа повторяет ловушку настоящих таблиц: строка «2026-12-03» в ячейке без текстового формата
 * превращается в дату, а «12345» — в число.
 */
import vm from 'node:vm';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const CODE_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'Code.gs');
const MOSCOW_OFFSET_MS = 3 * 3600 * 1000;

/** Админ-PIN тестового сервера; в боевом его вписывает владелец в свойства скрипта. */
export const TEST_ADMIN_PIN = '123456';

const pad = (n, width = 2) => String(n).padStart(width, '0');

/** Utilities.formatDate для шаблонов, которые использует Code.gs; всегда время Москвы. */
function formatDate(date, _tz, pattern) {
  const d = new Date(date.getTime() + MOSCOW_OFFSET_MS);
  return pattern.replace(/'([^']*)'|yyyy|MM|dd|HH|mm|ss/g, (token, literal) => {
    if (literal !== undefined) return literal;
    switch (token) {
      case 'yyyy': return pad(d.getUTCFullYear(), 4);
      case 'MM': return pad(d.getUTCMonth() + 1);
      case 'dd': return pad(d.getUTCDate());
      case 'HH': return pad(d.getUTCHours());
      case 'mm': return pad(d.getUTCMinutes());
      case 'ss': return pad(d.getUTCSeconds());
      default: return token;
    }
  });
}

class FakeSheet {
  constructor() {
    this.rows = [];
    this.maxRows = 1000;
    this.maxColumns = 26;
    this.textCells = new Set();
  }
  getLastRow() {
    for (let r = this.rows.length - 1; r >= 0; r--) if ((this.rows[r] ?? []).some((v) => v !== '' && v !== undefined)) return r + 1;
    return 0;
  }
  getMaxRows() { return this.maxRows; }
  getMaxColumns() { return this.maxColumns; }
  insertRowsAfter(_after, count) { this.maxRows += count; }
  setFrozenRows() {}
  appendRow(values) {
    const row = this.getLastRow() + 1;
    if (row > this.maxRows) this.maxRows = row;
    this.getRange(row, 1, 1, values.length).setValues([values]);
  }
  coerce(r, c, v) {
    if (v === null || v === undefined) return '';
    if (this.textCells.has(`${r},${c}`)) return String(v);
    if (typeof v === 'string') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(Date.parse(`${v}T00:00:00+03:00`));
      if (/^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v);
    }
    return v;
  }
  getRange(row, col, numRows = 1, numCols = 1) {
    const sheet = this;
    if (row < 1 || col < 1 || numRows < 1 || numCols < 1 || row + numRows - 1 > sheet.maxRows || col + numCols - 1 > sheet.maxColumns) {
      throw new Error('The coordinates or dimensions of the range are invalid.');
    }
    const put = (r, c, value) => {
      while (sheet.rows.length < r) sheet.rows.push([]);
      sheet.rows[r - 1][c - 1] = sheet.coerce(r, c, value);
    };
    return {
      getValues: () => {
        const out = [];
        for (let r = 0; r < numRows; r++) {
          const line = [];
          for (let c = 0; c < numCols; c++) line.push((sheet.rows[row - 1 + r] || [])[col - 1 + c] ?? '');
          out.push(line);
        }
        return out;
      },
      setValues: (values) => {
        if (values.length !== numRows || values.some((line) => line.length !== numCols)) throw new Error('The number of rows or columns in the data does not match the range.');
        values.forEach((line, r) => line.forEach((value, c) => put(row + r, col + c, value)));
      },
      setNumberFormat(format) {
        if (format !== '@') return this;
        for (let r = 0; r < numRows; r++) for (let c = 0; c < numCols; c++) sheet.textCells.add(`${row + r},${col + c}`);
        return this;
      },
      setFontWeight() { return this; },
    };
  }
}

/** Байты Apps Script — знаковые (-128…127), как Java byte[]. */
const toSigned = (buf) => Array.from(buf).map((b) => (b > 127 ? b - 256 : b));
const toBuffer = (bytes) => Buffer.from(bytes.map((b) => (b < 0 ? b + 256 : b)));

function makeBlob(bytes, contentType, name) {
  let blobName = name ?? null;
  return {
    getBytes: () => bytes.slice(),
    getContentType: () => contentType,
    getName: () => blobName,
    setName(n) { blobName = n; return this; },
  };
}

/** Диск в памяти: папки и файлы с id, корзина. */
function makeDrive() {
  const folders = new Map();
  const files = new Map();
  let seq = 0;
  const nextId = (prefix) => `${prefix}${++seq}`;

  function folderApi(f) {
    return {
      getId: () => f.id,
      getName: () => f.name,
      createFolder: (name) => folderApi(addFolder(name, f.id)),
      getFoldersByName: (name) => iterator([...folders.values()].filter((x) => x.parentId === f.id && x.name === name).map(folderApi)),
      createFile: (blob) => {
        const id = nextId('file');
        files.set(id, { id, name: blob.getName() ?? 'file', mime: blob.getContentType(), bytes: blob.getBytes(), trashed: false, folderId: f.id });
        return fileApi(files.get(id));
      },
    };
  }
  function fileApi(f) {
    return {
      getId: () => f.id,
      getName: () => f.name,
      getBlob: () => makeBlob(f.bytes, f.mime, f.name),
      getMimeType: () => f.mime,
      setTrashed: (v) => { f.trashed = Boolean(v); },
      isTrashed: () => f.trashed,
    };
  }
  function addFolder(name, parentId = null) {
    const id = nextId('folder');
    folders.set(id, { id, name, parentId });
    return folders.get(id);
  }
  function iterator(list) {
    let i = 0;
    return { hasNext: () => i < list.length, next: () => list[i++] };
  }
  const api = {
    createFolder: (name) => folderApi(addFolder(name)),
    getFolderById: (id) => {
      if (!folders.has(id)) throw new Error(`No folder ${id}`);
      return folderApi(folders.get(id));
    },
    getFileById: (id) => {
      if (!files.has(id)) throw new Error(`No file ${id}`);
      return fileApi(files.get(id));
    },
  };
  return { api, folders, files };
}

/**
 * @param {object} [options]
 * @param {number} [options.startAt]  «сейчас» (мс); по умолчанию среда 2026-12-16, 10:00 по Москве
 * @param {boolean} [options.realClock]  идти по настоящим часам (для локального мок-сервера)
 * @param {string|null} [options.adminPin]  админ-PIN; null — свойство не задано
 */
export function loadBackend({ startAt = Date.parse('2026-12-16T10:00:00+03:00'), realClock = false, adminPin = TEST_ADMIN_PIN } = {}) {
  const clock = { offset: 0, fixed: startAt, startedReal: Date.now() };
  const now = () => (realClock ? clock.fixed + (Date.now() - clock.startedReal) + clock.offset : clock.fixed + clock.offset);

  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(now());
      else super(...args);
    }
    static now() { return now(); }
  }

  const sheets = new Map();
  const spreadsheet = {
    getSheetByName: (name) => sheets.get(name) ?? null,
    insertSheet: (name) => { const s = new FakeSheet(); sheets.set(name, s); return s; },
  };
  const props = new Map([['SPREADSHEET_ID', 'fake-spreadsheet']]);
  if (adminPin !== null) props.set('ADMIN_PIN', adminPin);
  const cacheStore = new Map();
  const drive = makeDrive();

  const sandbox = {
    console,
    Date: FakeDate,
    Logger: { log() {} },
    SpreadsheetApp: { openById: () => spreadsheet, flush() {} },
    DriveApp: drive.api,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (props.has(k) ? props.get(k) : null),
        setProperty: (k, v) => { props.set(k, String(v)); },
        deleteProperty: (k) => { props.delete(k); },
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => {
          const hit = cacheStore.get(k);
          if (!hit || hit.expires <= now()) { cacheStore.delete(k); return null; }
          return hit.value;
        },
        put: (k, v, ttlSec = 600) => {
          if (String(v).length > 100000) throw new Error('Argument too large: value');
          cacheStore.set(k, { value: String(v), expires: now() + ttlSec * 1000 });
        },
        remove: (k) => { cacheStore.delete(k); },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({ setMimeType() { return this; }, getContent: () => text }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate,
      base64Decode: (s) => {
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw new Error('Could not decode string.');
        return toSigned(Buffer.from(s, 'base64'));
      },
      base64Encode: (bytes) => toBuffer(bytes).toString('base64'),
      newBlob: (bytes, contentType, name) => makeBlob(bytes, contentType, name),
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(CODE_PATH, 'utf8'), sandbox, { filename: 'Code.gs' });

  return {
    /** Публичный GET; `parameter` — как query-параметры. */
    get: (parameter = {}) => JSON.parse(sandbox.doGet({ parameter }).getContent()),
    /** POST с JSON-телом (страница шлёт его как text/plain). */
    post: (body) => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(body) } }).getContent()),
    /** Сырое тело — для проверок на мусор. */
    postRaw: (contents) => JSON.parse(sandbox.doPost({ postData: { contents } }).getContent()),
    /** Вызов функции верхнего уровня Code.gs. */
    run: (name, ...args) => sandbox[name](...args),
    advance: (ms) => { clock.offset += ms; },
    now,
    props,
    sheet: (name) => sheets.get(name) ?? null,
    drive,
    cache: cacheStore,
  };
}

/** Готовый к работе сервер: создан лист и папка, как после `setup` у владельца. */
export function setupBackend(options) {
  const b = loadBackend(options);
  b.run('setup');
  return b;
}
