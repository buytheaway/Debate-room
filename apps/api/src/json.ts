import { env } from './env';

const useStringJson =
  env.DATABASE_URL.startsWith('file:') || env.DATABASE_URL.includes('sqlite');

export function serializeJson<T>(value: T): T | string {
  if (useStringJson) {
    return JSON.stringify(value);
  }
  return value;
}

export function deserializeJson<T>(value: unknown, fallback: T): T {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  if (value === null || value === undefined) {
    return fallback;
  }
  return value as T;
}
