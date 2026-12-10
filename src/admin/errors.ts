import { ApiError } from '../shared/api';
import { ImageReadError } from '../shared/image';

/** Ошибка → фраза для координатора. */
export function errorText(err: unknown): string {
  if (err instanceof ImageReadError) return 'Эта картинка не открылась — выберите JPG или PNG.';
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'network': return 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.';
      case 'title_required': return 'Этот день уже открыт у всех. Без названия окошко закроется — впишите название.';
      case 'too_large': return 'Картинка слишком большая — выберите другую.';
      case 'invalid_pin': return 'PIN не подошёл.';
      case 'not_found': return 'Не нашлось на сервере — обновите страницу.';
      default: return 'Сервер ответил ошибкой. Попробуйте ещё раз.';
    }
  }
  return 'Что-то пошло не так. Попробуйте ещё раз.';
}

export const isAuthError = (err: unknown) => err instanceof ApiError && err.code === 'invalid_pin';
