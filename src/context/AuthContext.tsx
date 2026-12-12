import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, NetraApiClient } from "../services/api";
import {
  clearToken,
  DEFAULT_SERVER_URL,
  loadActiveServerUrl,
  loadSavedServers,
  loadToken,
  normalizeServerUrl,
  saveActiveServerUrl,
  saveToken,
} from "../services/storage";
import { NetraWebSocketClient } from "../services/ws";
import { WsStreamMessage } from "../types/netra";

interface AuthContextValue {
  booting: boolean;
  serverUrl: string;
  savedServers: string[];
  token: string | null;
  wsConnected: boolean;
  unackCount: number;
  lastWsEvent: WsStreamMessage | null;
  api: NetraApiClient;
  setServerUrl: (url: string) => Promise<void>;
  signIn: (
    serverInput: string,
    username: string,
    password: string
  ) => Promise<{ status: "authenticated" } | { status: "otp"; challenge: string }>;
  submitOtp: (challenge: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUnackCount: () => Promise<void>;
  subscribeWs: (listener: (msg: WsStreamMessage) => void) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [serverUrl, setServerUrlState] = useState(DEFAULT_SERVER_URL);
  const [savedServers, setSavedServers] = useState<string[]>([DEFAULT_SERVER_URL]);
  const [token, setToken] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [unackCount, setUnackCount] = useState(0);
  const [lastWsEvent, setLastWsEvent] = useState<WsStreamMessage | null>(null);

  const apiRef = useRef(new NetraApiClient(DEFAULT_SERVER_URL, null));
  const wsRef = useRef(new NetraWebSocketClient());

  const refreshUnackCount = useCallback(async () => {
    if (!apiRef.current.getAuthHeaders().Authorization) return;
    try {
      const res = await apiRef.current.getUnacknowledgedCount();
      setUnackCount(res.count || 0);
    } catch {
      // Ignore transient errors
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [activeUrl, servers, storedToken] = await Promise.all([
          loadActiveServerUrl(),
          loadSavedServers(),
          loadToken(),
        ]);
        if (!mounted) return;
        setServerUrlState(activeUrl);
        setSavedServers(servers);
        apiRef.current.setBaseUrl(activeUrl);

        if (storedToken) {
          apiRef.current.setToken(storedToken);
          try {
            await apiRef.current.verifySession();
            if (!mounted) return;
            setToken(storedToken);
          } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
              await clearToken();
              apiRef.current.setToken(null);
            } else {
              // Keep token if server is temporarily unreachable
              setToken(storedToken);
            }
          }
        }
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const ws = wsRef.current;
    const unsubStatus = ws.onStatus(setWsConnected);
    const unsubMsg = ws.onMessage((msg) => {
      setLastWsEvent(msg);
      if (msg.type === "event" || msg.event_id) {
        refreshUnackCount();
      }
    });

    if (token && serverUrl) {
      ws.connect(serverUrl, token);
      refreshUnackCount();
    } else {
      ws.disconnect();
      setUnackCount(0);
    }

    return () => {
      unsubStatus();
      unsubMsg();
      ws.disconnect();
    };
  }, [token, serverUrl, refreshUnackCount]);

  const setServerUrl = useCallback(async (url: string) => {
    const saved = await saveActiveServerUrl(url);
    setServerUrlState(saved);
    setSavedServers(await loadSavedServers());
    apiRef.current.setBaseUrl(saved);
  }, []);

  const signIn = useCallback(async (serverInput: string, username: string, password: string) => {
    const normalized = normalizeServerUrl(serverInput);
    if (!normalized) {
      throw new Error("Enter a valid Netra server URL");
    }
    const saved = await saveActiveServerUrl(normalized);
    setServerUrlState(saved);
    setSavedServers(await loadSavedServers());
    apiRef.current.setBaseUrl(saved);
    apiRef.current.setToken(null);

    const res = await apiRef.current.login(username.trim(), password);
    if (res.challenge) {
      return { status: "otp" as const, challenge: res.challenge };
    }
    if (!res.access_token) {
      throw new Error("Login succeeded without an access token");
    }
    await saveToken(res.access_token);
    apiRef.current.setToken(res.access_token);
    setToken(res.access_token);
    return { status: "authenticated" as const };
  }, []);

  const submitOtp = useCallback(async (challenge: string, code: string) => {
    const res = await apiRef.current.verifyOtp(challenge, code.trim(), true);
    if (!res.access_token) {
      throw new Error("OTP verification did not return an access token");
    }
    await saveToken(res.access_token);
    apiRef.current.setToken(res.access_token);
    setToken(res.access_token);
  }, []);

  const signOut = useCallback(async () => {
    wsRef.current.disconnect();
    await apiRef.current.logout();
    await clearToken();
    apiRef.current.setToken(null);
    setToken(null);
    setUnackCount(0);
  }, []);

  const subscribeWs = useCallback((listener: (msg: WsStreamMessage) => void) => {
    return wsRef.current.onMessage(listener);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      booting,
      serverUrl,
      savedServers,
      token,
      wsConnected,
      unackCount,
      lastWsEvent,
      api: apiRef.current,
      setServerUrl,
      signIn,
      submitOtp,
      signOut,
      refreshUnackCount,
      subscribeWs,
    }),
    [
      booting,
      serverUrl,
      savedServers,
      token,
      wsConnected,
      unackCount,
      lastWsEvent,
      setServerUrl,
      signIn,
      submitOtp,
      signOut,
      refreshUnackCount,
      subscribeWs,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
