import { CANVAS_H, CANVAS_W, DINO_SKINS, ENVIRONMENTS, GROUND_Y } from "../game/constants.ts";
import { POWER_UP_META } from "../game/PowerUpManager.ts";
import type { BossDirector } from "../game/BossDirector.ts";
import type { EventDirector } from "../game/EventDirector.ts";
import type { EchoReplaySample } from "../engine/EchoRecorder.ts";
import type { ObjectPool } from "../engine/Pool.ts";
import type {
  CollectibleEntity,
  DinoState,
  EnvironmentId,
  ObstacleEntity,
  ParticleEntity,
  Rect,
  RemoteRivalState,
} from "../types/game.ts";
import { drawBossEncounter } from "./BossRenderer.ts";
import { drawArticulatedDino } from "./DinoRenderer.ts";
import { EnvironmentRenderer } from "./EnvironmentRenderer.ts";
import { drawIntelligentObstacle } from "./ObstacleRenderer.ts";

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RenderFrameInput {
  time: number;
  scroll: number;
  envId: EnvironmentId;
  nextEnvId: EnvironmentId | null;
  envTransition: number;
  shake: number;
  dino: DinoState;
  dinoHitbox: Rect;
  skinId: string;
  shieldActive: boolean;
  phaseActive: boolean;
  crashed: boolean;
  highQuality: boolean;
  echoSample: EchoReplaySample | null;
  rivals: RemoteRivalState[];
  obstacles: ObjectPool<ObstacleEntity>;
  collectibles: ObjectPool<CollectibleEntity>;
  particles: ObjectPool<ParticleEntity>;
  events: EventDirector;
  boss: BossDirector;
  callouts: FloatingCallout[];
  showHitboxes: boolean;
  highContrastTelegraphs: boolean;
  rewindVisualAlpha: number;
  evolutionFlashAlpha: number;
  comboBreakAlpha: number;
}

export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly envRenderer = new EnvironmentRenderer();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Could not acquire 2D rendering context");
    }
    this.ctx = context;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = CANVAS_W * dpr;
    this.canvas.height = CANVAS_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  updateAmbient(dt: number, worldSpeed: number): void {
    this.envRenderer.update(dt, worldSpeed);
  }

  render(frame: RenderFrameInput): void {
    const ctx = this.ctx;
    ctx.save();

    if (frame.shake > 0.2) {
      const sx = (Math.random() - 0.5) * frame.shake * 2;
      const sy = (Math.random() - 0.5) * frame.shake * 2;
      ctx.translate(sx, sy);
    }

    // 1. Parallax Environment (with cross-fade transition + day/night + weather)
    this.envRenderer.render(
      ctx,
      frame.envId,
      frame.scroll,
      frame.time,
      frame.nextEnvId,
      frame.envTransition,
      frame.highQuality
    );

    // 2. Ground shadow under dino
    const distFromGround = Math.max(0, GROUND_Y - (frame.dino.y + frame.dino.h));
    const shadowScale = Math.max(0.35, 1 - distFromGround / 220);
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.beginPath();
    ctx.ellipse(
      frame.dino.x + frame.dino.w * 0.5,
      GROUND_Y + 4,
      26 * shadowScale,
      6 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // 3. Collectibles & Power-Ups
    const theme = ENVIRONMENTS[frame.envId];
    frame.collectibles.forEachActive((item) => {
      const bobY = item.y + Math.sin(item.phase) * 5;
      ctx.save();
      ctx.translate(item.x, bobY);

      if (item.kind === "powerup" && item.powerType) {
        const meta = POWER_UP_META[item.powerType];
        ctx.shadowColor = meta.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = "rgba(7, 13, 24, 0.9)";
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, item.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = meta.color;
        ctx.font = "900 10px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(meta.shortCode, 0, 1);
      } else {
        ctx.shadowColor = item.highRisk ? "#ffb347" : theme.accent;
        ctx.shadowBlur = 12;
        ctx.fillStyle = item.highRisk ? "#ffb347" : theme.accent;
        ctx.beginPath();
        ctx.moveTo(0, -item.r);
        ctx.lineTo(item.r * 0.8, 0);
        ctx.lineTo(0, item.r);
        ctx.lineTo(-item.r * 0.8, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // 4. Intelligent Obstacles
    frame.obstacles.forEachActive((obs) => {
      drawIntelligentObstacle(ctx, obs, frame.time, frame.highContrastTelegraphs);
    });

    // 5. Boss Chase Encounter
    drawBossEncounter(ctx, frame.boss);

    // 6. Echo Ghost & Live Multiplayer Rivals
    const skin = DINO_SKINS.find((s) => s.id === frame.skinId) ?? DINO_SKINS[0];
    if (frame.echoSample) {
      const ghostState: DinoState = {
        ...frame.dino,
        x: frame.dino.x + frame.echoSample.xOffset,
        y: frame.echoSample.y,
        ducking: frame.echoSample.ducking,
        gravityInverted: frame.echoSample.gravityInverted,
        evolutionStage: frame.echoSample.evolutionStage,
        squashX: 1,
        squashY: 1,
        dashTimer: 0,
        invulnTimer: 0,
      };
      drawArticulatedDino(ctx, ghostState, {
        skin,
        shieldActive: false,
        phaseActive: false,
        ghostAlpha: 0.36,
        ghostColor: "#38e8ff",
        label: frame.echoSample.label,
        time: frame.time,
      });
    }

    for (let i = 0; i < frame.rivals.length; i++) {
      const r = frame.rivals[i];
      const rivalSkin = DINO_SKINS.find((s) => s.id === r.skinId) ?? DINO_SKINS[1];
      const rivalOffset = Math.max(-90, Math.min(240, (r.score - 0) * 0.0 + (r.x - frame.dino.x)));
      const rivalState: DinoState = {
        ...frame.dino,
        x: Math.max(40, Math.min(CANVAS_W - 80, frame.dino.x + rivalOffset)),
        y: r.y,
        ducking: r.ducking,
        evolutionStage: r.evolutionStage,
        squashX: 1,
        squashY: 1,
        dashTimer: 0,
        invulnTimer: 0,
      };
      drawArticulatedDino(ctx, rivalState, {
        skin: rivalSkin,
        shieldActive: false,
        phaseActive: false,
        ghostAlpha: r.alive ? 0.56 : 0.22,
        ghostColor: "#ff7eb6",
        label: `${r.name} (${r.score})`,
        time: frame.time,
      });
    }

    // 7. Particles
    frame.particles.forEachActive((p) => {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.glow) {
        ctx.globalCompositeOperation = "lighter";
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 8. Player Dinosaur
    drawArticulatedDino(ctx, frame.dino, {
      skin,
      shieldActive: frame.shieldActive,
      phaseActive: frame.phaseActive || frame.dino.dashTimer > 0,
      crashed: frame.crashed,
      time: frame.time,
    });

    // 9. Environmental Event Hazards & Atmospherics
    frame.events.render(ctx, frame.dino);

    // 10. Evolution Shockwave Ring
    if (frame.evolutionFlashAlpha > 0.01) {
      const progress = 1 - frame.evolutionFlashAlpha;
      const radius = 35 + progress * 220;
      ctx.save();
      ctx.strokeStyle = `rgba(68, 229, 160, ${frame.evolutionFlashAlpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        frame.dino.x + frame.dino.w * 0.5,
        frame.dino.y + frame.dino.h * 0.5,
        radius,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    // 11. Floating Callouts
    for (let i = 0; i < frame.callouts.length; i++) {
      const c = frame.callouts[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.life / c.maxLife);
      ctx.font = "800 13px Inter, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = c.color;
      ctx.shadowColor = "rgba(0,0,0,0.85)";
      ctx.shadowBlur = 4;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }

    if (frame.showHitboxes) {
      ctx.strokeStyle = "#44e5a0";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        frame.dinoHitbox.x,
        frame.dinoHitbox.y,
        frame.dinoHitbox.w,
        frame.dinoHitbox.h
      );
      ctx.strokeStyle = "#ff5a5f";
      frame.obstacles.forEachActive((obs) => {
        ctx.strokeRect(obs.x + 5, obs.y + 4, obs.w - 10, obs.h - 8);
      });
    }

    if (frame.comboBreakAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 70, 95, ${frame.comboBreakAlpha * 0.25})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    if (frame.rewindVisualAlpha > 0.01) {
      ctx.fillStyle = `rgba(56, 232, 255, ${frame.rewindVisualAlpha * 0.22})`;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = `rgba(255, 255, 255, ${frame.rewindVisualAlpha * 0.08})`;
      for (let y = Math.floor(frame.time * 180) % 14; y < CANVAS_H; y += 14) {
        ctx.fillRect(0, y, CANVAS_W, 2);
      }
      ctx.font = "800 18px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#38e8ff";
      ctx.fillText("◀◀ CHRONO REWIND ENGAGED", CANVAS_W * 0.5, 42);
    }

    const vig = ctx.createRadialGradient(
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_W * 0.34,
      CANVAS_W * 0.5,
      CANVAS_H * 0.5,
      CANVAS_W * 0.65
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(4, 8, 14, 0.38)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.restore();
  }
}
