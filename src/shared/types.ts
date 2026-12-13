export type Branch = 'Калуга' | 'Нижний Новгород';
export const BRANCHES: readonly Branch[] = ['Калуга', 'Нижний Новгород'];

export type LockedDay = { date: string; state: 'locked' };
/** `image` — метка версии картинки дня (момент загрузки) или `null`, если картинки нет. */
export type OpenDay = { date: string; state: 'open'; title: string; emoji: string; image: string | null; text: string; task: string | null };
export type PublicDay = LockedDay | OpenDay;
export type Calendar = { today: string; now: string; days: PublicDay[] };

export type DayInput = { date: string; title: string; emoji: string; text: string; taskOn: boolean; taskText: string };
/** `manualOpen` — координатор открыл день раньше срока; `open` — день виден всем (наступил или открыт вручную). */
export type AdminDay = DayInput & { image: string | null; updatedAt: string; manualOpen: boolean; open: boolean };

export type Photo = { full: string; thumb: string };
export type Submission = { date: string; name: string; branch: Branch; group: string; text: string; photos: Photo[] };
export type Answer = { id: string; at: string; date: string; name: string; branch: Branch; group: string; text: string; thumbs: string[]; photoIds: string[]; hidden: boolean };
