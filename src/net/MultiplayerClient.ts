import type { EnvironmentId, GameModeId, RemoteRivalState } from "../types/game.ts";

export interface RoomPlayerInfo {
  id: string;
  name: string;
  skinId: string;
  ready: boolean;
  score: number;
  finished: boolean;
}

export interface RoomRaceResult {
  id: string;
  name: string;
  score: number;
  distance: number;
  place: number;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  mode: GameModeId;
  environment: EnvironmentId;
  status: "waiting" | "countdown" | "racing" | "finished";
  countdown: number;
  players: RoomPlayerInfo[];
  results: RoomRaceResult[];
}

export interface GlobalLeaderboardRow {
  id: number;
  player_name: string;
  score: number;
  distance: number;
  mode: string;
  environment: string;
  skin_id: string;
  evolution_stage: number;
  created_at: string;
}

export interface SubmitRunPayload {
  playerName: string;
  score: number;
  distance: number;
  durationSec: number;
  mode: GameModeId;
  environment: EnvironmentId;
  skinId: string;
  evolutionStage: number;
}

export interface MultiplayerCallbacks {
  onStatusChange: (connected: boolean, message: string) => void;
  onRoomUpdate: (room: RoomSnapshot | null) => void;
  onRaceStart: (mode: GameModeId, environment: EnvironmentId) => void;
  onRivalsUpdate: (rivals: RemoteRivalState[]) => void;
}

const SERVER_URL_KEY = "dre_server_url_v1";

export class MultiplayerClient {
  public connected = false;
  public selfId: string | null = null;
  public room: RoomSnapshot | null = null;
  public statusMessage = "Local Mode — Connect to race server for live rooms";
  private ws: WebSocket | null = null;
  private rivalsMap = new Map<string, RemoteRivalState>();
  private readonly callbacks: MultiplayerCallbacks;
  private serverBaseUrl: string;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
    this.serverBaseUrl = this.detectBaseUrl();
  }

  private detectBaseUrl(): string {
    if (typeof window === "undefined") return "http://localhost:3000";
    try {
      const saved = localStorage.getItem(SERVER_URL_KEY);
      if (saved && saved.trim()) {
        return this.toHttpBase(saved.trim());
      }
    } catch {
      // ignore
    }
    const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env
      ?.VITE_API_URL;
    if (envUrl && envUrl.trim()) {
      return this.toHttpBase(envUrl.trim());
    }
    return window.location.origin;
  }

  private toHttpBase(raw: string): string {
    const trimmed = raw.replace(/\/+$/, "").replace(/\/ws$/i, "");
    if (trimmed.startsWith("wss://")) return `https://${trimmed.slice(6)}`;
    if (trimmed.startsWith("ws://")) return `http://${trimmed.slice(5)}`;
    return trimmed;
  }

  private getWsUrl(customUrl?: string): string {
    if (customUrl && customUrl.trim()) {
      const clean = customUrl.trim().replace(/\/+$/, "");
      try {
        localStorage.setItem(SERVER_URL_KEY, clean);
      } catch {
        // ignore
      }
      this.serverBaseUrl = this.toHttpBase(clean);
      if (clean.startsWith("https://")) return `wss://${clean.slice(8)}/ws`;
      if (clean.startsWith("http://")) return `ws://${clean.slice(7)}/ws`;
      return clean.endsWith("/ws") ? clean : `${clean}/ws`;
    }
    const httpBase = this.serverBaseUrl;
    if (httpBase.startsWith("https://")) return `wss://${httpBase.slice(8)}/ws`;
    if (httpBase.startsWith("http://")) return `ws://${httpBase.slice(7)}/ws`;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/ws`;
  }

  async checkServerHealth(): Promise<{ ok: boolean; storage?: string }> {
    try {
      const res = await fetch(`${this.serverBaseUrl}/api/health`);
      if (!res.ok) return { ok: false };
      const data = (await res.json()) as { ok?: boolean; storage?: string };
      return { ok: Boolean(data.ok), storage: data.storage };
    } catch {
      return { ok: false };
    }
  }

  async fetchGlobalLeaderboard(mode = "all"): Promise<{
    online: boolean;
    rows: GlobalLeaderboardRow[];
    error?: string;
  }> {
    try {
      const res = await fetch(
        `${this.serverBaseUrl}/api/leaderboard?mode=${encodeURIComponent(mode)}`
      );
      if (!res.ok) {
        return {
          online: false,
          rows: [],
          error:
            res.status === 404
              ? "Backend API not detected on this static host. Run `npm start` locally or deploy the Node.js server separately."
              : `Server responded ${res.status}`,
        };
      }
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("application/json")) {
        return {
          online: false,
          rows: [],
          error: "Static host detected — Global Leaderboard requires the separate Node.js backend.",
        };
      }
      const data = (await res.json()) as { rows: GlobalLeaderboardRow[] };
      return { online: true, rows: data.rows ?? [] };
    } catch {
      return {
        online: false,
        rows: [],
        error: "Multiplayer server offline. Start it with `npm start` for global scores.",
      };
    }
  }

  async submitGlobalRun(payload: SubmitRunPayload): Promise<{
    accepted: boolean;
    reason?: string;
  }> {
    try {
      const res = await fetch(`${this.serverBaseUrl}/api/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const ctype = res.headers.get("content-type") || "";
      if (!ctype.includes("application/json")) {
        return { accepted: false, reason: "Static host (no backend API)" };
      }
      const data = (await res.json()) as { accepted?: boolean; error?: string };
      if (!res.ok || !data.accepted) {
        return { accepted: false, reason: data.error || "Run validation rejected" };
      }
      return { accepted: true };
    } catch {
      return { accepted: false, reason: "Server offline" };
    }
  }

  connect(customWsUrl?: string): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        resolve(true);
        return;
      }
      this.disconnect();
      const wsUrl = this.getWsUrl(customWsUrl);
      try {
        const socket = new WebSocket(wsUrl);
        this.ws = socket;

        const timeout = setTimeout(() => {
          if (!this.connected) {
            socket.close();
            this.statusMessage = "Connection timed out — is the server running?";
            this.callbacks.onStatusChange(false, this.statusMessage);
            resolve(false);
          }
        }, 4000);

        socket.onopen = () => {
          clearTimeout(timeout);
          this.connected = true;
          this.statusMessage = "Connected to Dino Rush Evolution Server";
          this.callbacks.onStatusChange(true, this.statusMessage);
          resolve(true);
        };

        socket.onmessage = (evt) => {
          this.handleMessage(String(evt.data));
        };

        socket.onclose = () => {
          clearTimeout(timeout);
          this.connected = false;
          this.room = null;
          this.rivalsMap.clear();
          this.callbacks.onRivalsUpdate([]);
          this.callbacks.onRoomUpdate(null);
          this.statusMessage = "Disconnected — Solo / Local Mode Active";
          this.callbacks.onStatusChange(false, this.statusMessage);
        };

        socket.onerror = () => {
          clearTimeout(timeout);
          this.statusMessage = "Server unreachable — Start backend with `npm start`";
          this.callbacks.onStatusChange(false, this.statusMessage);
          resolve(false);
        };
      } catch {
        this.statusMessage = "Invalid WebSocket URL";
        this.callbacks.onStatusChange(false, this.statusMessage);
        resolve(false);
      }
    });
  }

  disconnect(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.connected = false;
    this.room = null;
    this.rivalsMap.clear();
    this.callbacks.onRivalsUpdate([]);
    this.callbacks.onRoomUpdate(null);
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  createRoom(playerName: string, skinId: string, mode: GameModeId, environment: EnvironmentId): void {
    this.send({ type: "create_room", playerName, skinId, mode, environment });
  }

  joinRoom(code: string, playerName: string, skinId: string): void {
    this.send({ type: "join_room", code: code.trim().toUpperCase(), playerName, skinId });
  }

  toggleReady(ready: boolean): void {
    this.send({ type: "set_ready", ready });
  }

  startRace(): void {
    this.send({ type: "start_race" });
  }

  leaveRoom(): void {
    this.send({ type: "leave_room" });
    this.room = null;
    this.rivalsMap.clear();
    this.callbacks.onRivalsUpdate([]);
    this.callbacks.onRoomUpdate(null);
  }

  sendTelemetry(telemetry: {
    x: number;
    y: number;
    ducking: boolean;
    score: number;
    skinId: string;
    evolutionStage: number;
    alive: boolean;
  }): void {
    if (!this.connected || !this.room || this.room.status !== "racing") return;
    this.send({ type: "state", ...telemetry });
  }

  reportFinish(score: number, distance: number): void {
    if (!this.connected || !this.room) return;
    this.send({ type: "finish_run", score, distance });
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === "welcome") {
      this.selfId = String(msg.id ?? "");
    } else if (msg.type === "room_state") {
      this.room = msg.room as RoomSnapshot;
      this.callbacks.onRoomUpdate(this.room);
    } else if (msg.type === "race_start") {
      const mode = (msg.mode as GameModeId) ?? "classic";
      const env = (msg.environment as EnvironmentId) ?? "ancient_lost_world";
      this.rivalsMap.clear();
      this.callbacks.onRaceStart(mode, env);
    } else if (msg.type === "rival_state") {
      const id = String(msg.id ?? "");
      if (!id || id === this.selfId) return;
      this.rivalsMap.set(id, {
        id,
        name: String(msg.name ?? "Rival"),
        x: Number(msg.x) || 136,
        y: Number(msg.y) || 282,
        score: Number(msg.score) || 0,
        skinId: String(msg.skinId ?? "ember"),
        evolutionStage: Number(msg.evolutionStage) || 1,
        ducking: Boolean(msg.ducking),
        alive: Boolean(msg.alive),
        lastSeenMs: performance.now(),
      });
      this.callbacks.onRivalsUpdate(Array.from(this.rivalsMap.values()));
    } else if (msg.type === "error") {
      this.statusMessage = String(msg.message ?? "Server error");
      this.callbacks.onStatusChange(this.connected, this.statusMessage);
    }
  }
}
