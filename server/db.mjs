import fs from "node:fs";
import path from "node:path";

export async function createPersistentStore(dbFilePath) {
  const resolved = path.resolve(dbFilePath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });

  // Prefer Node's native built-in SQLite (Node 22.5+ / 24+)
  try {
    const sqlite = await import("node:sqlite");
    if (sqlite?.DatabaseSync) {
      const db = new sqlite.DatabaseSync(resolved);
      db.exec(`
        CREATE TABLE IF NOT EXISTS leaderboard (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          player_name TEXT NOT NULL,
          score INTEGER NOT NULL,
          distance INTEGER NOT NULL,
          duration_sec REAL NOT NULL,
          mode TEXT NOT NULL,
          environment TEXT NOT NULL,
          skin_id TEXT NOT NULL,
          evolution_stage INTEGER NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_leaderboard_score ON leaderboard(score DESC);
        CREATE TABLE IF NOT EXISTS race_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          room_code TEXT NOT NULL,
          winner_name TEXT NOT NULL,
          winner_score INTEGER NOT NULL,
          player_count INTEGER NOT NULL,
          created_at TEXT NOT NULL
        );
      `);

      const insertStmt = db.prepare(`
        INSERT INTO leaderboard (
          player_name, score, distance, duration_sec, mode, environment, skin_id, evolution_stage, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const selectAllStmt = db.prepare(`
        SELECT id, player_name, score, distance, mode, environment, skin_id, evolution_stage, created_at
        FROM leaderboard
        ORDER BY score DESC, id ASC
        LIMIT ?
      `);

      const selectModeStmt = db.prepare(`
        SELECT id, player_name, score, distance, mode, environment, skin_id, evolution_stage, created_at
        FROM leaderboard
        WHERE mode = ?
        ORDER BY score DESC, id ASC
        LIMIT ?
      `);

      const insertRaceStmt = db.prepare(`
        INSERT INTO race_history (room_code, winner_name, winner_score, player_count, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);

      return {
        kind: "sqlite",
        insertRun(run) {
          const createdAt = new Date().toISOString();
          const info = insertStmt.run(
            run.playerName,
            run.score,
            run.distance,
            run.durationSec,
            run.mode,
            run.environment,
            run.skinId,
            run.evolutionStage,
            createdAt
          );
          return {
            id: Number(info.lastInsertRowid),
            player_name: run.playerName,
            score: run.score,
            distance: run.distance,
            mode: run.mode,
            environment: run.environment,
            skin_id: run.skinId,
            evolution_stage: run.evolutionStage,
            created_at: createdAt,
          };
        },
        getTopLeaderboard(mode = "all", limit = 25) {
          const cap = Math.max(1, Math.min(100, Number(limit) || 25));
          if (!mode || mode === "all") {
            return selectAllStmt.all(cap);
          }
          return selectModeStmt.all(mode, cap);
        },
        recordRace(roomCode, winnerName, winnerScore, playerCount) {
          insertRaceStmt.run(
            roomCode,
            winnerName,
            winnerScore,
            playerCount,
            new Date().toISOString()
          );
        },
        close() {
          db.close();
        },
      };
    }
  } catch {
    // Fall back to JSON persistence when running on older Node versions
  }

  const jsonPath = `${resolved}.json`;
  let state = { leaderboard: [], raceHistory: [], nextId: 1 };
  try {
    if (fs.existsSync(jsonPath)) {
      state = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    }
  } catch {
    state = { leaderboard: [], raceHistory: [], nextId: 1 };
  }

  const flush = () => {
    fs.writeFileSync(jsonPath, JSON.stringify(state, null, 2));
  };

  return {
    kind: "json-fallback",
    insertRun(run) {
      const row = {
        id: state.nextId++,
        player_name: run.playerName,
        score: run.score,
        distance: run.distance,
        mode: run.mode,
        environment: run.environment,
        skin_id: run.skinId,
        evolution_stage: run.evolutionStage,
        created_at: new Date().toISOString(),
      };
      state.leaderboard.push(row);
      state.leaderboard.sort((a, b) => b.score - a.score);
      state.leaderboard = state.leaderboard.slice(0, 500);
      flush();
      return row;
    },
    getTopLeaderboard(mode = "all", limit = 25) {
      const cap = Math.max(1, Math.min(100, Number(limit) || 25));
      const rows =
        !mode || mode === "all"
          ? state.leaderboard
          : state.leaderboard.filter((r) => r.mode === mode);
      return rows.slice(0, cap);
    },
    recordRace(roomCode, winnerName, winnerScore, playerCount) {
      state.raceHistory.push({
        roomCode,
        winnerName,
        winnerScore,
        playerCount,
        createdAt: new Date().toISOString(),
      });
      flush();
    },
    close() {},
  };
}
