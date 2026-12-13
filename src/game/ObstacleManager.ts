import { CANVAS_W, ENVIRONMENTS, GROUND_Y } from "./constants.ts";
import { ALL_POWER_UP_TYPES } from "./PowerUpManager.ts";
import type { ObjectPool } from "../engine/Pool.ts";
import type {
  CollectibleEntity,
  DinoState,
  EnvironmentId,
  ObstacleBehavior,
  ObstacleEntity,
  PowerUpType,
} from "../types/game.ts";

export interface SpawnContext {
  elapsed: number;
  speed: number;
  intensity: number;
  environment: EnvironmentId;
  nextId: () => number;
}

export class ObstacleManager {
  spawnWave(
    obstacles: ObjectPool<ObstacleEntity>,
    collectibles: ObjectPool<CollectibleEntity>,
    ctx: SpawnContext
  ): void {
    const theme = ENVIRONMENTS[ctx.environment];
    const spawnX = CANVAS_W + 70;
    const behavior = this.pickBehavior(ctx.elapsed, ctx.intensity);

    if (behavior === "combo_gate") {
      this.spawnComboGate(obstacles, collectibles, ctx, spawnX, theme.midLayer, theme.accent);
      return;
    }

    if (behavior === "horizontal_patrol") {
      const y = GROUND_Y - (Math.random() < 0.5 ? 92 : 132);
      obstacles.acquire((o) => {
        this.resetBase(o, ctx.nextId(), "drone", "horizontal_patrol", spawnX, y, 52, 30);
        o.vx = -65 - Math.random() * 55;
        o.color = theme.midLayer;
        o.accent = "#38e8ff";
      });
      this.maybeSpawnShardArc(collectibles, ctx.nextId, spawnX + 120, GROUND_Y - 145, true);
      return;
    }

    if (behavior === "lane_shifter") {
      const startHigh = Math.random() < 0.5;
      const startY = startHigh ? GROUND_Y - 134 : GROUND_Y - 58;
      const targetY = startHigh ? GROUND_Y - 60 : GROUND_Y - 134;
      obstacles.acquire((o) => {
        this.resetBase(o, ctx.nextId(), "shifter", "lane_shifter", spawnX, startY, 44, 34);
        o.laneTargetY = targetY;
        o.warnDuration = 0.72;
        o.warnTimer = 0.72;
        o.color = theme.midLayer;
        o.accent = "#ffb347";
      });
      this.maybeSpawnShardArc(collectibles, ctx.nextId, spawnX + 95, GROUND_Y - 95, false);
      return;
    }

    if (behavior === "telegraph_trap") {
      obstacles.acquire((o) => {
        this.resetBase(o, ctx.nextId(), "laser_trap", "telegraph_trap", spawnX, GROUND_Y - 82, 26, 82);
        o.warnDuration = 0.75;
        o.warnTimer = 0.75;
        o.armed = false; // Harmless until telegraph completes!
        o.phaseable = true;
        o.color = "#3b1728";
        o.accent = "#ff5a6e";
      });
      return;
    }

    if (behavior === "reactive_stalker") {
      obstacles.acquire((o) => {
        this.resetBase(o, ctx.nextId(), "stalker", "reactive_stalker", spawnX, GROUND_Y - 46, 42, 44);
        o.warnDuration = 0.35;
        o.color = theme.midLayer;
        o.accent = "#c084fc";
      });
      return;
    }

    // Standard static monolith or aerial drone
    const aerial = ctx.elapsed > 10 && Math.random() < 0.32;
    if (aerial) {
      const y = Math.random() < 0.55 ? GROUND_Y - 88 : GROUND_Y - 128;
      obstacles.acquire((o) => {
        this.resetBase(o, ctx.nextId(), "drone", "static", spawnX, y, 50, 30);
        o.color = theme.midLayer;
        o.accent = theme.accent;
      });
    } else {
      const wide = Math.random() < 0.32;
      const w = wide ? 52 : 30;
      const h = wide ? 60 : 48 + Math.random() * 18;
      obstacles.acquire((o) => {
        this.resetBase(o, ctx.nextId(), "monolith", "static", spawnX, GROUND_Y - h, w, h);
        o.color = theme.midLayer;
        o.accent = theme.groundLine;
      });
    }

    // Optional shard or power-up
    const rollItem = Math.random();
    if (rollItem < 0.28) {
      const pType = ALL_POWER_UP_TYPES[Math.floor(Math.random() * ALL_POWER_UP_TYPES.length)];
      this.maybeSpawnShardArc(
        collectibles,
        ctx.nextId,
        spawnX + 125,
        GROUND_Y - (85 + Math.random() * 65),
        false,
        pType
      );
    } else if (rollItem < 0.72) {
      const highRisk = Math.random() < 0.34;
      this.maybeSpawnShardArc(
        collectibles,
        ctx.nextId,
        spawnX + 105,
        highRisk ? GROUND_Y - 155 : GROUND_Y - 78,
        highRisk
      );
    }
  }

  private spawnComboGate(
    obstacles: ObjectPool<ObstacleEntity>,
    collectibles: ObjectPool<CollectibleEntity>,
    ctx: SpawnContext,
    spawnX: number,
    color: string,
    accent: string
  ): void {
    // Ground monolith + high drone forming an exciting jump-thread gap with bonus amber shards!
    obstacles.acquire((o) => {
      this.resetBase(o, ctx.nextId(), "monolith", "combo_gate", spawnX, GROUND_Y - 48, 30, 48);
      o.color = color;
      o.accent = accent;
    });
    obstacles.acquire((o) => {
      this.resetBase(o, ctx.nextId(), "drone", "combo_gate", spawnX + 12, GROUND_Y - 188, 48, 28);
      o.color = color;
      o.accent = "#ffb347";
    });
    // High-risk collectible reward inside the threaded route
    for (let i = 0; i < 3; i++) {
      collectibles.acquire((c) => {
        c.id = ctx.nextId();
        c.kind = "shard";
        c.x = spawnX - 18 + i * 32;
        c.y = GROUND_Y - 108 - (i === 1 ? 12 : 0);
        c.r = 11;
        c.phase = i * 0.7;
        c.highRisk = true;
        c.value = 60;
      });
    }
  }

  private maybeSpawnShardArc(
    collectibles: ObjectPool<CollectibleEntity>,
    nextId: () => number,
    x: number,
    y: number,
    highRisk: boolean,
    powerUpType?: PowerUpType
  ): void {
    collectibles.acquire((c) => {
      c.id = nextId();
      c.kind = powerUpType ? "powerup" : "shard";
      c.powerType = powerUpType;
      c.x = x;
      c.y = y;
      c.r = powerUpType ? 14 : highRisk ? 11 : 9;
      c.phase = Math.random() * 6;
      c.highRisk = highRisk;
      c.value = highRisk ? 55 : 25;
    });
  }

  private pickBehavior(elapsed: number, intensity: number): ObstacleBehavior {
    const roll = Math.random();
    if (elapsed < 8) return "static";
    if (elapsed < 18) {
      if (roll < 0.25) return "horizontal_patrol";
      if (roll < 0.42) return "telegraph_trap";
      return "static";
    }
    if (roll < 0.16 * intensity) return "combo_gate";
    if (roll < 0.34) return "lane_shifter";
    if (roll < 0.5) return "telegraph_trap";
    if (roll < 0.66) return "reactive_stalker";
    if (roll < 0.8) return "horizontal_patrol";
    return "static";
  }

  private resetBase(
    o: ObstacleEntity,
    id: number,
    kind: string,
    behavior: ObstacleBehavior,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    o.id = id;
    o.kind = kind;
    o.behavior = behavior;
    o.x = x;
    o.y = y;
    o.baseY = y;
    o.w = w;
    o.h = h;
    o.vx = 0;
    o.vy = 0;
    o.phase = Math.random() * Math.PI * 2;
    o.warnTimer = 0;
    o.warnDuration = 0;
    o.armed = true;
    o.reacted = false;
    o.passed = false;
    o.nearMissAwarded = false;
    o.phaseable = true;
    o.laneTargetY = y;
  }

  updateObstacle(o: ObstacleEntity, dt: number, worldSpeed: number, dino: DinoState): void {
    o.x -= (worldSpeed - o.vx) * dt;
    o.phase += dt * 6;

    if (o.behavior === "lane_shifter") {
      if (o.warnTimer > 0 && o.x < CANVAS_W * 0.78) {
        o.warnTimer = Math.max(0, o.warnTimer - dt);
      } else if (o.warnTimer <= 0 && o.x < CANVAS_W * 0.78) {
        const diff = o.laneTargetY - o.y;
        o.y += diff * Math.min(1, dt * 11);
      }
    } else if (o.behavior === "telegraph_trap") {
      if (!o.armed && o.x < CANVAS_W * 0.82) {
        o.warnTimer -= dt;
        if (o.warnTimer <= 0) {
          o.armed = true;
        }
      }
    } else if (o.behavior === "reactive_stalker") {
      const distX = o.x - dino.x;
      if (!o.reacted && distX > 160 && distX < 390 && !dino.grounded) {
        o.reacted = true;
        o.warnTimer = 0.25;
        // Executes a single fair counter-hop/hover adjustment
        o.vy = -420;
      }
      if (o.warnTimer > 0) {
        o.warnTimer = Math.max(0, o.warnTimer - dt);
      }
      if (o.reacted) {
        o.vy += 1250 * dt;
        o.y += o.vy * dt;
        if (o.y >= GROUND_Y - o.h) {
          o.y = GROUND_Y - o.h;
          o.vy = 0;
        }
      }
    }
  }
}
