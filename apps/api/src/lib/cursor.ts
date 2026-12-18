export const encodeCursor = (payload: Record<string, unknown>): string =>
  Buffer.from(JSON.stringify(payload)).toString('base64url');

export const decodeCursor = <T = Record<string, unknown>>(cursor?: string | null): T | null => {
  if (!cursor) return null;
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
};

export const clampLimit = (limit: number | undefined, fallback = 20, max = 50) =>
  Math.min(Math.max(limit ?? fallback, 1), max);
