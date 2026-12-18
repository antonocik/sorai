import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createSoraiClient, type TokenStore } from '@sorai/api-client';
import type { AuthTokens } from '@sorai/shared';

const STORAGE_KEY = 'sorai.auth.v1';
let cached: AuthTokens | null = null;

const tokenStore: TokenStore = {
  getAccessToken: () => cached?.accessToken ?? null,
  getRefreshToken: () => cached?.refreshToken ?? null,
  setTokens: (tokens: AuthTokens) => {
    cached = tokens;
    void SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(tokens)).catch(() => undefined);
  },
  clear: () => {
    cached = null;
    void SecureStore.deleteItemAsync(STORAGE_KEY).catch(() => undefined);
  },
};

const emulatorFallback = Platform.select({
  android: 'http://10.0.2.2:4000',
  default: 'http://localhost:4000',
})!;

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? emulatorFallback;
export const WS_URL = process.env.EXPO_PUBLIC_WS_URL ?? API_URL;

export const api = createSoraiClient({ baseUrl: API_URL, wsUrl: WS_URL, tokenStore });

export const hydrateAuth = async () => {
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEY);
    cached = raw ? (JSON.parse(raw) as AuthTokens) : null;
  } catch {
    cached = null;
  }
};

export { tokenStore };
