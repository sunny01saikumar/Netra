import { WsStreamMessage } from "../types/netra";

type MessageListener = (msg: WsStreamMessage) => void;
type StatusListener = (connected: boolean) => void;

export class NetraWebSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private delayMs = 3000;
  private disposed = true;
  private baseUrl = "";
  private token = "";
  private messageListeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();

  connect(baseUrl: string, token: string): void {
    this.disconnect();
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.token = token;
    this.disposed = false;
    this.delayMs = 3000;
    this.openSocket();
  }

  disconnect(): void {
    this.disposed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.emitStatus(false);
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  private emitStatus(connected: boolean): void {
    this.statusListeners.forEach((fn) => fn(connected));
  }

  private openSocket(): void {
    if (this.disposed || !this.baseUrl || !this.token) return;
    const wsUrl = this.baseUrl.replace(/^http/i, "ws") + "/ws/v1/stream";
    try {
      // React Native WebSocket accepts a 3rd options argument with Cookie header
      const WsCtor = WebSocket as unknown as new (
        url: string,
        protocols?: string | string[],
        options?: { headers?: Record<string, string> }
      ) => WebSocket;
      const socket = new WsCtor(wsUrl, undefined, {
        headers: { Cookie: `edge_session=${this.token}` },
      });
      this.ws = socket;

      socket.onopen = () => {
        if (this.disposed) {
          try {
            socket.close();
          } catch {
            // Ignore
          }
          return;
        }
        this.delayMs = 3000;
        this.emitStatus(true);
      };

      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data || "{}")) as WsStreamMessage;
          this.messageListeners.forEach((fn) => fn(parsed));
        } catch {
          // Ignore unparseable frames
        }
      };

      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          // Ignore
        }
      };

      socket.onclose = () => {
        this.ws = null;
        this.emitStatus(false);
        if (!this.disposed) {
          const wait = this.delayMs;
          this.delayMs = Math.min(this.delayMs * 2, 30000);
          this.reconnectTimer = setTimeout(() => this.openSocket(), wait);
        }
      };
    } catch {
      this.emitStatus(false);
    }
  }
}
