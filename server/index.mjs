import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { WebSocketServer } from "ws";
import { createPersistentStore } from "./db.mjs";
import { RoomManager } from "./roomManager.mjs";
import { validateRunPayload } from "./validator.mjs";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 32_768) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("Malformed JSON"));
      }
    });
    req.on("error", reject);
  });
}

export async function createGameServer(options = {}) {
  const port = options.port ?? Number(process.env.PORT || 3000);
  const rootDir = options.rootDir ?? process.cwd();
  const dbPath = options.dbPath ?? path.join(rootDir, "data", "dino_rush.sqlite");
  const distDir = options.distDir ?? path.join(rootDir, "dist");

  const store = await createPersistentStore(dbPath);
  const roomManager = new RoomManager(store);
  const submitTimestamps = new Map();

  function isRateLimited(ip) {
    const now = Date.now();
    const list = (submitTimestamps.get(ip) || []).filter((t) => now - t < 60_000);
    if (list.length >= 20) {
      submitTimestamps.set(ip, list);
      return true;
    }
    list.push(now);
    submitTimestamps.set(ip, list);
    return false;
  }

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = reqUrl.pathname;

    // Basic CORS headers for local Vite dev / separated frontend hosting
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === "/api/health" && req.method === "GET") {
      sendJson(res, 200, {
        ok: true,
        storage: store.kind,
        rooms: roomManager.roomCount,
      });
      return;
    }

    if (pathname === "/api/leaderboard" && req.method === "GET") {
      const mode = reqUrl.searchParams.get("mode") || "all";
      const limit = Number(reqUrl.searchParams.get("limit") || 25);
      const rows = store.getTopLeaderboard(mode, limit);
      sendJson(res, 200, { rows, storage: store.kind });
      return;
    }

    if (pathname === "/api/runs" && req.method === "POST") {
      const ip = req.socket?.remoteAddress || "unknown";
      if (isRateLimited(ip)) {
        sendJson(res, 429, { accepted: false, error: "Too many submissions. Try again shortly." });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const result = validateRunPayload(body);
        if (!result.valid) {
          sendJson(res, 400, { accepted: false, error: result.error });
          return;
        }
        const row = store.insertRun(result.clean);
        sendJson(res, 201, { accepted: true, row });
      } catch (err) {
        sendJson(res, 400, { accepted: false, error: err?.message || "Invalid request" });
      }
      return;
    }

    // Serve built production frontend from dist/ if present
    if (fs.existsSync(distDir)) {
      const safeRel = path.normalize(pathname === "/" ? "/index.html" : pathname).replace(/^(\.\.[/\\])+/, "");
      let filePath = path.join(distDir, safeRel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, "index.html");
      }
      if (fs.existsSync(filePath)) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    sendJson(res, 404, {
      error: "Frontend build not found. Run `npm run build` first, or use Vite dev server (`npm run dev`).",
    });
  });

  const wss = new WebSocketServer({ server, path: "/ws" });
  let nextClientId = 1;

  wss.on("connection", (ws) => {
    const client = { id: `p${nextClientId++}`, ws };
    ws.send(JSON.stringify({ type: "welcome", id: client.id }));

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      switch (msg.type) {
        case "create_room":
          roomManager.createRoom(client, msg);
          break;
        case "join_room":
          roomManager.joinRoom(client, msg);
          break;
        case "leave_room":
          roomManager.leaveRoom(client);
          break;
        case "set_ready":
          roomManager.setReady(client, msg.ready);
          break;
        case "start_race":
          roomManager.startRace(client);
          break;
        case "state":
          roomManager.relayState(client, msg);
          break;
        case "finish_run":
          roomManager.finishRun(client, msg);
          break;
        default:
          break;
      }
    });

    ws.on("close", () => {
      roomManager.leaveRoom(client);
    });
  });

  await new Promise((resolve) => {
    server.listen(port, resolve);
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;

  return {
    port: actualPort,
    store,
    server,
    wss,
    async close() {
      await new Promise((resolve) => wss.close(resolve));
      await new Promise((resolve) => server.close(resolve));
      store.close();
    },
  };
}
