export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'bad_request', message, details);

export const unauthorized = (message = 'Autentikasi diperlukan') =>
  new AppError(401, 'unauthorized', message);

export const forbidden = (message = 'Akses ditolak') => new AppError(403, 'forbidden', message);

export const notFound = (message = 'Data tidak ditemukan') => new AppError(404, 'not_found', message);

export const conflict = (message: string) => new AppError(409, 'conflict', message);

export const tooManyRequests = (message = 'Terlalu banyak permintaan') =>
  new AppError(429, 'rate_limited', message);

export const paymentRequired = (message = 'Saldo tidak cukup') =>
  new AppError(402, 'insufficient_balance', message);

export const internal = (message = 'Terjadi kesalahan pada server') =>
  new AppError(500, 'internal_error', message);
