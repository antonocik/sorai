import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../env';
import { unauthorized } from './errors';

export interface AccessTokenPayload {
  sub: string;
  username: string;
  role: 'USER' | 'CREATOR' | 'ADMIN';
  sid: string;
}

export const signAccessToken = (payload: AccessTokenPayload): string =>
  jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL,
    issuer: 'sorai',
  } satisfies SignOptions);

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'sorai' }) as AccessTokenPayload;
  } catch {
    throw unauthorized('Token tidak valid atau sudah kedaluwarsa');
  }
};

export const decodeAccessToken = (token: string): AccessTokenPayload | null => {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'sorai' }) as AccessTokenPayload;
  } catch {
    return null;
  }
};
