/** Типы для тестов страницы, которые гоняют настоящий Code.gs (см. gas-harness.mjs). */
export const TEST_ADMIN_PIN: string;
export type Backend = {
  get(parameter?: Record<string, string>): any;
  post(body: unknown): any;
  postRaw(contents: string): any;
  run(name: string, ...args: unknown[]): any;
  advance(ms: number): void;
  now(): number;
};
export function loadBackend(options?: { startAt?: number; realClock?: boolean; adminPin?: string | null }): Backend;
export function setupBackend(options?: { startAt?: number; realClock?: boolean; adminPin?: string | null }): Backend;
