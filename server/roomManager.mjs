import { sanitizePlayerName } from "./validator.mjs";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode(existing) {
  for (let attempt = 0; attempt < 30; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `DR${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export class RoomManager {
  constructor(store) {
    this.store = store;
    this.rooms = new Map();
    this.clientRoom = new Map(); // clientId -> roomCode
  }

  get roomCount() {
    return this.rooms.size;
  }

  createRoom(client, { playerName, skinId, mode, environment }) {
    this.leaveRoom(client);
    const code = generateCode(this.rooms);
    const room = {
      code,
      hostId: client.id,
      mode: mode || "classic",
      environment: environment || "ancient_lost_world",
      status: "waiting",
      countdown: 0,
      players: new Map(),
      results: [],
    };
    room.players.set(client.id, {
      id: client.id,
      ws: client.ws,
      name: sanitizePlayerName(playerName),
      skinId: String(skinId || "rex").slice(0, 20),
      ready: true,
      score: 0,
      distance: 0,
      finished: false,
    });
    this.rooms.set(code, room);
    this.clientRoom.set(client.id, code);
    this.broadcastRoomState(room);
    return room;
  }

  joinRoom(client, { code, playerName, skinId }) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) {
      this.send(client.ws, { type: "error", message: `Room ${cleanCode} not found.` });
      return null;
    }
    if (room.players.size >= 8) {
      this.send(client.ws, { type: "error", message: "Room is full (max 8 pilots)." });
      return null;
    }
    this.leaveRoom(client);
    room.players.set(client.id, {
      id: client.id,
      ws: client.ws,
      name: sanitizePlayerName(playerName),
      skinId: String(skinId || "ember").slice(0, 20),
      ready: false,
      score: 0,
      distance: 0,
      finished: false,
    });
    this.clientRoom.set(client.id, cleanCode);
    this.broadcastRoomState(room);
    return room;
  }

  leaveRoom(client) {
    const code = this.clientRoom.get(client.id);
    if (!code) return;
    this.clientRoom.delete(client.id);
    const room = this.rooms.get(code);
    if (!room) return;
    room.players.delete(client.id);

    if (room.players.size === 0) {
      this.rooms.delete(code);
      return;
    }

    if (room.hostId === client.id) {
      const nextHost = room.players.values().next().value;
      if (nextHost) room.hostId = nextHost.id;
    }
    this.broadcastRoomState(room);
  }

  setReady(client, ready) {
    const room = this.getClientRoom(client);
    if (!room) return;
    const player = room.players.get(client.id);
    if (!player) return;
    player.ready = Boolean(ready);
    this.broadcastRoomState(room);
  }

  startRace(client) {
    const room = this.getClientRoom(client);
    if (!room) return;
    if (room.hostId !== client.id) {
      this.send(client.ws, { type: "error", message: "Only the room host can start the race." });
      return;
    }
    room.status = "racing";
    room.results = [];
    for (const pl of room.players.values()) {
      pl.score = 0;
      pl.distance = 0;
      pl.finished = false;
    }
    this.broadcastRoomState(room);
    this.broadcast(room, {
      type: "race_start",
      mode: room.mode,
      environment: room.environment,
    });
  }

  relayState(client, msg) {
    const room = this.getClientRoom(client);
    if (!room || room.status !== "racing") return;
    const player = room.players.get(client.id);
    if (!player) return;

    const score = Math.max(0, Math.min(5_000_000, Math.floor(Number(msg.score) || 0)));
    player.score = score;

    const payload = {
      type: "rival_state",
      id: client.id,
      name: player.name,
      x: Math.max(0, Math.min(1120, Number(msg.x) || 136)),
      y: Math.max(0, Math.min(420, Number(msg.y) || 282)),
      ducking: Boolean(msg.ducking),
      score,
      skinId: String(msg.skinId || player.skinId).slice(0, 20),
      evolutionStage: Math.max(1, Math.min(5, Math.floor(Number(msg.evolutionStage) || 1))),
      alive: msg.alive !== false,
    };

    for (const peer of room.players.values()) {
      if (peer.id !== client.id) {
        this.send(peer.ws, payload);
      }
    }
  }

  finishRun(client, msg) {
    const room = this.getClientRoom(client);
    if (!room) return;
    const player = room.players.get(client.id);
    if (!player) return;

    player.score = Math.max(0, Math.min(5_000_000, Math.floor(Number(msg.score) || 0)));
    player.distance = Math.max(0, Math.min(1_000_000, Math.floor(Number(msg.distance) || 0)));
    player.finished = true;

    const ranked = Array.from(room.players.values())
      .filter((p) => p.finished)
      .sort((a, b) => b.score - a.score)
      .map((p, idx) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        distance: p.distance,
        place: idx + 1,
      }));

    room.results = ranked;
    const allDone = Array.from(room.players.values()).every((p) => p.finished);
    if (allDone && ranked.length > 0) {
      room.status = "finished";
      this.store.recordRace(room.code, ranked[0].name, ranked[0].score, room.players.size);
    }

    this.broadcastRoomState(room);
  }

  getClientRoom(client) {
    const code = this.clientRoom.get(client.id);
    return code ? this.rooms.get(code) : null;
  }

  serializeRoom(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      mode: room.mode,
      environment: room.environment,
      status: room.status,
      countdown: room.countdown,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        skinId: p.skinId,
        ready: p.ready,
        score: p.score,
        finished: p.finished,
      })),
      results: room.results,
    };
  }

  broadcastRoomState(room) {
    this.broadcast(room, { type: "room_state", room: this.serializeRoom(room) });
  }

  broadcast(room, payload) {
    const raw = JSON.stringify(payload);
    for (const peer of room.players.values()) {
      if (peer.ws.readyState === 1) {
        peer.ws.send(raw);
      }
    }
  }

  send(ws, payload) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify(payload));
    }
  }
}
