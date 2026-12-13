import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import WebSocket from "ws";
import { createGameServer } from "../server/index.mjs";

function waitForMessage(ws: WebSocket, predicate: (msg: Record<string, unknown>) => boolean) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for WS message")), 3000);
    const onMessage = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off("message", onMessage);
        resolve(msg);
      }
    };
    ws.on("message", onMessage);
  });
}

test("Server validates runs, persists to SQLite, and runs 2-player WebSocket room races", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dre-test-"));
  const dbPath = path.join(tmpDir, "test.sqlite");
  const srv = await createGameServer({ port: 0, dbPath, rootDir: process.cwd() });
  const baseUrl = `http://127.0.0.1:${srv.port}`;

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; storage: string };
    assert.equal(health.ok, true);
    assert.equal(health.storage, "sqlite");

    // 2. Reject implausible tampered score
    const badRes = await fetch(`${baseUrl}/api/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: "Cheater",
        score: 999999,
        distance: 50,
        durationSec: 2,
        mode: "classic",
        environment: "ancient_lost_world",
        skinId: "rex",
        evolutionStage: 1,
      }),
    });
    assert.equal(badRes.status, 400);

    // 3. Accept valid run & retrieve from global leaderboard
    const okRes = await fetch(`${baseUrl}/api/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerName: "ApexPilot",
        score: 1850,
        distance: 920,
        durationSec: 48,
        mode: "classic",
        environment: "cyber_jungle",
        skinId: "rex",
        evolutionStage: 3,
      }),
    });
    assert.equal(okRes.status, 201);

    const lbRes = await fetch(`${baseUrl}/api/leaderboard?mode=classic`);
    const lb = (await lbRes.json()) as { rows: Array<{ player_name: string; score: number }> };
    assert.equal(lb.rows.length, 1);
    assert.equal(lb.rows[0].player_name, "ApexPilot");
    assert.equal(lb.rows[0].score, 1850);

    // 4. WebSocket 2-player room creation, join code, live state relay, and finish
    const ws1 = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
    const ws2 = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);

    await Promise.all([
      waitForMessage(ws1, (m) => m.type === "welcome"),
      waitForMessage(ws2, (m) => m.type === "welcome"),
    ]);

    const roomCreatedP = waitForMessage(ws1, (m) => m.type === "room_state");
    ws1.send(
      JSON.stringify({
        type: "create_room",
        playerName: "HostDino",
        skinId: "rex",
        mode: "classic",
        environment: "frozen_planet",
      })
    );
    const createdMsg = await roomCreatedP;
    const room = createdMsg.room as { code: string; players: unknown[] };
    assert.equal(room.code.length, 6);

    const joinedP = waitForMessage(
      ws1,
      (m) => m.type === "room_state" && ((m.room as { players: unknown[] }).players.length === 2)
    );
    ws2.send(
      JSON.stringify({
        type: "join_room",
        code: room.code,
        playerName: "RivalDino",
        skinId: "ember",
      })
    );
    await joinedP;

    const raceStart1 = waitForMessage(ws1, (m) => m.type === "race_start");
    const raceStart2 = waitForMessage(ws2, (m) => m.type === "race_start");
    ws1.send(JSON.stringify({ type: "start_race" }));
    await Promise.all([raceStart1, raceStart2]);

    const rivalStateP = waitForMessage(ws2, (m) => m.type === "rival_state");
    ws1.send(
      JSON.stringify({
        type: "state",
        x: 136,
        y: 220,
        score: 420,
        skinId: "rex",
        evolutionStage: 2,
        alive: true,
      })
    );
    const rivalState = await rivalStateP;
    assert.equal(rivalState.name, "HostDino");
    assert.equal(rivalState.score, 420);

    const finishedP = waitForMessage(
      ws1,
      (m) => m.type === "room_state" && (m.room as { status: string }).status === "finished"
    );
    ws1.send(JSON.stringify({ type: "finish_run", score: 1200, distance: 610 }));
    ws2.send(JSON.stringify({ type: "finish_run", score: 1450, distance: 730 }));
    const finishedMsg = await finishedP;
    const finishedRoom = finishedMsg.room as {
      results: Array<{ name: string; place: number; score: number }>;
    };
    assert.equal(finishedRoom.results[0].name, "RivalDino");
    assert.equal(finishedRoom.results[0].place, 1);

    ws1.close();
    ws2.close();
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
