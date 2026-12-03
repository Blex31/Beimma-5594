import { hc } from "hono/client";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppType } from "@template/web";
import { getCustomerToken } from "./customer-auth";

export const API_BASE_URL =
  Constants.expoConfig?.extra?.apiUrl ||
  process.env.EXPO_PUBLIC_API_URL;

const SESSION_KEY = "beimma_mobile_cart_session";
let _sessionId: string | null = null;

export async function hydrateApiSession(): Promise<void> {
  try {
    _sessionId = await AsyncStorage.getItem(SESSION_KEY);
    if (!_sessionId) {
      _sessionId = "mobile_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      await AsyncStorage.setItem(SESSION_KEY, _sessionId);
    }
  } catch {
    _sessionId = "mobile_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

const client = hc<AppType>(API_BASE_URL!, {
  fetch: (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, key) => headers.set(key, value));
    if (!headers.has("Authorization")) {
      const token = getCustomerToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(input, { ...init, headers });
  },
});

export const api = client.api;

export function getSessionId(): string {
  if (!_sessionId) {
    _sessionId = "mobile_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    void AsyncStorage.setItem(SESSION_KEY, _sessionId).catch(() => undefined);
  }
  return _sessionId;
}
