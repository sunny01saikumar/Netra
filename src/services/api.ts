import {
  AuthLoginResponse,
  CameraConfigItem,
  LiveDiagnosticsResponse,
  NetraEvent,
  NvrCamerasResponse,
  NvrDownloadTicketRequest,
  NvrDownloadTicketResponse,
  NvrRecordingsResponse,
  NvrStatusResponse,
  RegisteredModel,
  SnoozeItem,
  SystemHealthResponse,
} from "../types/netra";

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const len = bytes.length;
  const parts: string[] = [];
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    parts.push(
      BASE64_CHARS[(triplet >> 18) & 63] +
        BASE64_CHARS[(triplet >> 12) & 63] +
        (i + 1 < len ? BASE64_CHARS[(triplet >> 6) & 63] : "=") +
        (i + 2 < len ? BASE64_CHARS[triplet & 63] : "=")
    );
  }
  return parts.join("");
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export class NetraApiClient {
  private baseUrl: string;
  private token: string | null;
  private snapshotCache = new Map<string, string>();

  constructor(baseUrl: string, token: string | null = null) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = token;
  }

  setBaseUrl(baseUrl: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.snapshotCache.clear();
  }

  setToken(token: string | null): void {
    this.token = token;
    if (!token) this.snapshotCache.clear();
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getAuthHeaders(): Record<string, string> {
    return this.token ? { Authorization: `Bearer ${this.token}` } : {};
  }

  private async fetchBinaryDataUri(
    path: string,
    timeoutMs = 10000,
    externalSignal?: AbortSignal
  ): Promise<string> {
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", onExternalAbort);
      }
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        headers: this.getAuthHeaders(),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new ApiError(`HTTP ${res.status}`, res.status);
      }
      const buf = await res.arrayBuffer();
      const contentType = res.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
      const b64 = arrayBufferToBase64(buf);
      return `data:${contentType};base64,${b64}`;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  async fetchCameraFrameDataUri(
    cameraId: string,
    liveOnly = true,
    signal?: AbortSignal
  ): Promise<string> {
    const encodedId = encodeURIComponent(cameraId);
    const path = `/api/v1/cameras/${encodedId}/frame?live_only=${liveOnly ? "true" : "false"}&t=${Date.now()}`;
    return this.fetchBinaryDataUri(path, 9000, signal);
  }

  async fetchSnapshotDataUri(snapshotPath: string, signal?: AbortSignal): Promise<string> {
    const cleaned = snapshotPath.replace(/^\/+/, "");
    const path = cleaned.startsWith("api/v1/snapshots/")
      ? `/${cleaned}`
      : `/api/v1/snapshots/${cleaned}`;
    const cached = this.snapshotCache.get(path);
    if (cached) return cached;
    const dataUri = await this.fetchBinaryDataUri(path, 12000, signal);
    if (this.snapshotCache.size >= 40) {
      const oldestKey = this.snapshotCache.keys().next().value;
      if (oldestKey) this.snapshotCache.delete(oldestKey);
    }
    this.snapshotCache.set(path, dataUri);
    return dataUri;
  }

  private async request<T>(path: string, init: RequestInit = {}, timeoutMs = 10000): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {
        ...this.getAuthHeaders(),
        ...((init.headers as Record<string, string> | undefined) ?? {}),
      };
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers,
        signal: controller.signal,
      });
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const body = await res.json();
          if (body?.detail) detail = String(body.detail);
        } catch {
          // Ignore non-JSON error body
        }
        throw new ApiError(detail, res.status);
      }
      if (res.status === 204) return undefined as T;
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err instanceof Error && err.name === "AbortError") {
        throw new ApiError("Request timed out connecting to Netra server", 408);
      }
      throw new ApiError(
        err instanceof Error ? err.message : "Network error connecting to Netra server",
        0
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async checkHealthz(): Promise<{ status: string; uptime_seconds: number }> {
    return this.request("/healthz", {}, 5000);
  }

  async login(username: string, password: string): Promise<AuthLoginResponse> {
    const body = `username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`;
    return this.request<AuthLoginResponse>("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
  }

  async verifyOtp(challenge: string, code: string, trustDevice = true): Promise<AuthLoginResponse> {
    return this.request<AuthLoginResponse>("/api/v1/auth/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challenge, code, trust_device: trustDevice }),
    });
  }

  async verifySession(): Promise<{ authenticated: boolean; username?: string }> {
    return this.request("/api/v1/auth/verify");
  }

  async logout(): Promise<void> {
    try {
      await this.request("/api/v1/auth/logout", { method: "POST" }, 4000);
    } catch {
      // Clear local session regardless of server response
    }
  }

  async getSystemHealth(): Promise<SystemHealthResponse> {
    return this.request("/api/v1/system/health");
  }

  async getLiveDiagnostics(logLines = 100): Promise<LiveDiagnosticsResponse> {
    return this.request(`/api/v1/system/diagnostics/live?log_lines=${logLines}`);
  }

  async getSecurityMode(): Promise<{ security_mode: string }> {
    return this.request("/api/v1/system/security-mode");
  }

  async setSecurityMode(mode: string): Promise<{ security_mode: string }> {
    return this.request("/api/v1/system/security-mode", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ security_mode: mode }),
    });
  }

  async getCameras(): Promise<CameraConfigItem[]> {
    return this.request("/api/v1/cameras");
  }

  async getEvents(limit = 50, className?: string): Promise<NetraEvent[]> {
    const query = new URLSearchParams({ limit: String(limit) });
    if (className && className !== "all" && className !== "unack") {
      query.set("class_name", className);
    }
    return this.request(`/api/v1/events?${query.toString()}`);
  }

  async getUnacknowledgedCount(): Promise<{ count: number }> {
    return this.request("/api/v1/events/unacknowledged/count");
  }

  async acknowledgeEvent(eventId: string): Promise<void> {
    await this.request(`/api/v1/events/${encodeURIComponent(eventId)}/acknowledge`, {
      method: "POST",
    });
  }

  async acknowledgeAllEvents(): Promise<void> {
    await this.request("/api/v1/events/acknowledge-all", { method: "POST" });
  }

  async deleteEvent(eventId: string): Promise<void> {
    await this.request(`/api/v1/events/${encodeURIComponent(eventId)}`, {
      method: "DELETE",
    });
  }

  async getModels(): Promise<RegisteredModel[]> {
    return this.request("/api/v1/models");
  }

  async toggleModel(modelId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v1/models/${encodeURIComponent(modelId)}/toggle`, {
      method: "POST",
    });
  }

  async getSnoozes(): Promise<{ snoozes: SnoozeItem[] }> {
    return this.request("/api/v1/alerts/snooze");
  }

  async snoozeAll(minutes = 30): Promise<void> {
    await this.request("/api/v1/alerts/snooze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minutes }),
    });
  }

  async clearSnoozes(): Promise<void> {
    await this.request("/api/v1/alerts/snooze", { method: "DELETE" });
  }

  async getNvrStatus(): Promise<NvrStatusResponse> {
    return this.request("/api/v1/nvr/status", {}, 15000);
  }

  async getNvrCameras(): Promise<NvrCamerasResponse> {
    return this.request("/api/v1/nvr/cameras", {}, 15000);
  }

  async getNvrRecordingsByCamera(
    cameraId: string,
    date: string,
    startTime = "00:00",
    endTime = "23:59"
  ): Promise<NvrRecordingsResponse> {
    const q = new URLSearchParams({
      camera_id: cameraId,
      date,
      start_time: startTime,
      end_time: endTime,
    });
    return this.request(`/api/v1/nvr/recordings?${q.toString()}`, {}, 20000);
  }

  async getNvrRecordings(
    channel: number,
    date: string,
    startTime = "00:00",
    endTime = "23:59"
  ): Promise<NvrRecordingsResponse> {
    const q = new URLSearchParams({
      channel: String(channel),
      date,
      start_time: startTime,
      end_time: endTime,
    });
    return this.request(`/api/v1/nvr/recordings?${q.toString()}`, {}, 20000);
  }

  async createNvrDownloadTicket(
    payload: NvrDownloadTicketRequest
  ): Promise<NvrDownloadTicketResponse> {
    return this.request(
      "/api/v1/nvr/download-ticket",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
      20000
    );
  }
}
