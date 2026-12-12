import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const TOKEN_KEY = "netra_auth_token";
const SERVER_URL_KEY = "netra_active_server_url";
const SAVED_SERVERS_KEY = "netra_saved_servers";

export const DEFAULT_SERVER_URL = "https://pi.tail8ea7a1.ts.net";
const LEGACY_PRIVATE_URL = "http://100.113.88.61:8000";

export async function saveToken(token: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return;
  }
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  }
}

export async function loadToken(): Promise<string | null> {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(TOKEN_KEY);
  }
  try {
    const val = await SecureStore.getItemAsync(TOKEN_KEY);
    if (val) return val;
  } catch {
    // Fallback to AsyncStorage
  }
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function clearToken(): Promise<void> {
  if (Platform.OS !== "web") {
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } catch {
      // Ignore secure store errors on clear
    }
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export async function saveActiveServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url);
  await AsyncStorage.setItem(SERVER_URL_KEY, normalized);
  const existing = await loadSavedServers();
  const next = [normalized, ...existing.filter((item) => item !== normalized)].slice(0, 6);
  await AsyncStorage.setItem(SAVED_SERVERS_KEY, JSON.stringify(next));
  return normalized;
}

export async function loadActiveServerUrl(): Promise<string> {
  const stored = await AsyncStorage.getItem(SERVER_URL_KEY);
  const normalized = stored ? normalizeServerUrl(stored) : "";
  if (!normalized || normalized === LEGACY_PRIVATE_URL) {
    await saveActiveServerUrl(DEFAULT_SERVER_URL);
    return DEFAULT_SERVER_URL;
  }
  return normalized;
}

export async function loadSavedServers(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_SERVERS_KEY);
    if (!raw) return [DEFAULT_SERVER_URL];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const cleaned = parsed.filter(
        (x): x is string => typeof x === "string" && x.length > 0 && x !== LEGACY_PRIVATE_URL
      );
      if (cleaned.length > 0) {
        return cleaned.includes(DEFAULT_SERVER_URL)
          ? cleaned
          : [DEFAULT_SERVER_URL, ...cleaned];
      }
    }
  } catch {
    // Ignore malformed JSON
  }
  return [DEFAULT_SERVER_URL];
}
