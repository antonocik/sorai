'use client';

import { createSoraiClient, type TokenStore } from '@sorai/api-client';
import type { AuthTokens, UserDTO } from '@sorai/shared';
import { createDemoSocket, demoFetch, isDemoMode } from './demo';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? API_URL;

const STORAGE_KEY = 'sorai.auth.v1';

const readTokens = (): AuthTokens | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthTokens) : null;
  } catch {
    return null;
  }
};

const tokenStore: TokenStore = {
  getAccessToken: () => readTokens()?.accessToken ?? null,
  getRefreshToken: () => readTokens()?.refreshToken ?? null,
  setTokens: (tokens: AuthTokens) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    }
  },
  clear: () => {
    if (typeof window !== 'undefined') window.localStorage.removeItem(STORAGE_KEY);
  },
};

let authListener: ((user: UserDTO | null) => void) | null = null;

export const setAuthListener = (listener: (user: UserDTO | null) => void) => {
  authListener = listener;
};

const demoMode = isDemoMode();

if (demoMode && typeof window !== 'undefined' && !readTokens()) {
  tokenStore.setTokens({
    accessToken: 'demo-access-token',
    refreshToken: 'demo-refresh-token',
    expiresIn: 86_400,
  });
  window.localStorage.setItem('sorai.demo.user', 'rina_visual');
}

export const api = createSoraiClient({
  baseUrl: API_URL,
  wsUrl: WS_URL,
  tokenStore,
  fetchImpl: demoMode ? demoFetch : undefined,
  onAuthChange: (user) => authListener?.(user),
});

if (demoMode) {
  api.connectDmSocket = async () => createDemoSocket() as never;
  api.connectLiveSocket = async () => createDemoSocket() as never;
}

export const DEMO_MODE = demoMode;
