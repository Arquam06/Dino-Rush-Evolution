import { CANVAS_H, CANVAS_W, GROUND_Y } from "./constants.ts";
import { rectsIntersect } from "../engine/Collision.ts";
import type { DinoState, EnvironmentalEventType, Rect } from "../types/game.ts";

export interface EventHazard {
  kind: "meteor" | "lightning" | "crack";
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  warnTimer: number;
  activeTimer: number;
  armed: boolean;
}

export const ALL_ENVIRONMENTAL_EVENTS: EnvironmentalEventType[] = [
  "meteor_shower",
  "electric_storm",
  "gravity_distortion",
  "sandstorm",
  "low_visibility",
  "time_dilation",
  "collapsing_terrain",
];

const EVENT_LABELS: Record<EnvironmentalEventType, string> = {
  meteor_shower: "METEOR SHOWER INCOMING",
  electric_storm: "ELECTRIC STORM DETECTED",
  gravity_distortion: "GRAVITY DISTORTION FIELD",
  sandstorm: "HIGH-VELOCITY SANDSTORM",
  low_visibility: "BLACKOUT FOG — LOW VISIBILITY",
  time_dilation: "TEMPORAL TIME DILATION",
  collapsing_terrain: "SEISMIC TERRAIN COLLAPSE",
};

export class EventDirector {
  public activeEvent: EnvironmentalEventType | null = null;
  public warningText: string | null = null;
  public hazards: EventHazard[] = [];

  private cooldownTimer = 14;
  private warnTimer = 0;
  private activeTimer = 0;
  private pendingEvent: EnvironmentalEventType | null = null;
  private subSpawnTimer = 0;
  private phase = 0;

  reset(): void {
    this.activeEvent = null;
    this.pendingEvent = null;
    this.warningText = null;
    this.hazards = [];
    this.cooldownTimer = 13;
    this.warnTimer = 0;
    this.activeTimer = 0;
    this.subSpawnTimer = 0;
    this.phase = 0;
  }

  update(
    dt: number,
    worldSpeed: number,
    elapsed: number,
    onWarningStart?: (label: string) => void
  ): { hitHazard: boolean } {
    this.phase += dt;

    if (!this.activeEvent && !this.pendingEvent) {
      if (elapsed > 8) {
        this.cooldownTimer -= dt;
        if (this.cooldownTimer <= 0) {
          const next =
            ALL_ENVIRONMENTAL_EVENTS[
              Math.floor(Math.random() * ALL_ENVIRONMENTAL_EVENTS.length)
            ];
          this.pendingEvent = next;
          this.warnTimer = 2.0;
          this.warningText = `⚠ ${EVENT_LABELS[next]}`;
          onWarningStart?.(this.warningText);
        }
      }
      return { hitHazard: false };
    }

    if (this.pendingEvent) {
      this.warnTimer -= dt;
      if (this.warnTimer <= 0) {
        this.activeEvent = this.pendingEvent;
        this.pendingEvent = null;
        this.activeTimer = 8.5;
        this.subSpawnTimer = 0.25;
        this.warningText = EVENT_LABELS[this.activeEvent];
      }
      return { hitHazard: false };
    }

    // Active event simulation
    this.activeTimer -= dt;
    this.subSpawnTimer -= dt;

    if (this.activeEvent === "meteor_shower" && this.subSpawnTimer <= 0) {
      this.subSpawnTimer = 0.95;
      const targetX = 240 + Math.random() * (CANVAS_W - 280);
      this.hazards.push({
        kind: "meteor",
        x: targetX + 180,
        y: -30,
        w: 28,
        h: 28,
        vx: -230,
        vy: 380,
        warnTimer: 0.45,
        activeTimer: 1.4,
        armed: false,
      });
    } else if (this.activeEvent === "electric_storm" && this.subSpawnTimer <= 0) {
      this.subSpawnTimer = 1.45;
      const strikeX = 320 + Math.random() * 520;
      this.hazards.push({
        kind: "lightning",
        x: strikeX,
        y: 0,
        w: 32,
        h: GROUND_Y,
        vx: -worldSpeed * 0.5,
        vy: 0,
        warnTimer: 0.85,
        activeTimer: 0.35,
        armed: false,
      });
    } else if (this.activeEvent === "collapsing_terrain" && this.subSpawnTimer <= 0) {
      this.subSpawnTimer = 1.6;
      this.hazards.push({
        kind: "crack",
        x: CANVAS_W + 20,
        y: GROUND_Y - 6,
        w: 84,
        h: 22,
        vx: -worldSpeed,
        vy: 0,
        warnTimer: 0.55,
        activeTimer: 4.0,
        armed: false,
      });
    }

    // Update active event hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      if (hz.warnTimer > 0) {
        hz.warnTimer -= dt;
        if (hz.kind === "lightning" || hz.kind === "crack") {
          hz.x += hz.vx * dt;
        }
        if (hz.warnTimer <= 0) {
          hz.armed = true;
        }
      } else {
        hz.x += hz.vx * dt;
        hz.y += hz.vy * dt;
        hz.activeTimer -= dt;
      }

      if (
        hz.activeTimer <= 0 ||
        hz.y > GROUND_Y + 40 ||
        hz.x + hz.w < -60
      ) {
        this.hazards.splice(i, 1);
      }
    }

    if (this.activeTimer <= 0) {
      this.activeEvent = null;
      this.warningText = null;
      this.cooldownTimer = 14 + Math.random() * 6;
    }

    return { hitHazard: false };
  }

  checkPlayerCollision(playerBox: Rect): boolean {
    for (let i = 0; i < this.hazards.length; i++) {
      const hz = this.hazards[i];
      if (!hz.armed) continue;
      if (rectsIntersect(playerBox, { x: hz.x + 3, y: hz.y + 3, w: hz.w - 6, h: hz.h - 4 })) {
        return true;
      }
    }
    return false;
  }

  getSpeedMultiplier(): number {
    if (this.activeEvent === "time_dilation") {
      return 0.85 + Math.sin(this.phase * 2.2) * 0.25;
    }
    if (this.activeEvent === "sandstorm") {
      return 0.94;
    }
    return 1;
  }

  getGravityMultiplier(): number {
    return this.activeEvent === "gravity_distortion" ? 0.68 : 1;
  }

  render(ctx: CanvasRenderingContext2D, dino: DinoState): void {
    // Draw event hazards
    for (let i = 0; i < this.hazards.length; i++) {
      const hz = this.hazards[i];
      ctx.save();
      if (hz.kind === "meteor") {
        if (!hz.armed) {
          ctx.strokeStyle = "rgba(255, 130, 70, 0.65)";
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(hz.x, 0);
          ctx.lineTo(hz.x - 160, GROUND_Y);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.shadowColor = "#ff7b47";
          ctx.shadowBlur = 14;
          ctx.fillStyle = "#ff914d";
          ctx.beginPath();
          ctx.arc(hz.x + 14, hz.y + 14, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fff1c1";
          ctx.beginPath();
          ctx.arc(hz.x + 14, hz.y + 14, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (hz.kind === "lightning") {
        if (!hz.armed) {
          ctx.fillStyle = "rgba(56, 232, 255, 0.16)";
          ctx.fillRect(hz.x, 0, hz.w, GROUND_Y);
          ctx.fillStyle = "#38e8ff";
          ctx.font = "bold 12px monospace";
          ctx.textAlign = "center";
          ctx.fillText("⚡", hz.x + hz.w * 0.5, 44);
        } else {
          ctx.shadowColor = "#8be9ff";
          ctx.shadowBlur = 18;
          ctx.fillStyle = "#dffaff";
          ctx.fillRect(hz.x + 6, 0, hz.w - 12, GROUND_Y);
        }
      } else if (hz.kind === "crack") {
        ctx.fillStyle = hz.armed ? "#05070c" : "rgba(255, 179, 71, 0.45)";
        ctx.fillRect(hz.x, GROUND_Y - 4, hz.w, 22);
        ctx.strokeStyle = "#ffb347";
        ctx.lineWidth = 2;
        ctx.strokeRect(hz.x, GROUND_Y - 4, hz.w, 22);
      }
      ctx.restore();
    }

    // Atmospheric screen effects for active events
    if (this.activeEvent === "sandstorm") {
      ctx.save();
      ctx.fillStyle = "rgba(218, 152, 86, 0.18)";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.strokeStyle = "rgba(255, 214, 150, 0.35)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 18; i++) {
        const y = ((i * 29 + this.phase * 60) % CANVAS_H);
        const x = CANVAS_W - (((this.phase * 620 + i * 97) % (CANVAS_W + 140)));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 75, y + 6);
        ctx.stroke();
      }
      ctx.restore();
    } else if (this.activeEvent === "low_visibility") {
      ctx.save();
      const spotlight = ctx.createRadialGradient(
        dino.x + 140,
        dino.y + 10,
        90,
        dino.x + 140,
        dino.y + 10,
        420
      );
      spotlight.addColorStop(0, "rgba(0, 0, 0, 0)");
      spotlight.addColorStop(0.65, "rgba(4, 7, 14, 0.62)");
      spotlight.addColorStop(1, "rgba(2, 4, 9, 0.88)");
      ctx.fillStyle = spotlight;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.restore();
    } else if (this.activeEvent === "gravity_distortion") {
      ctx.save();
      ctx.strokeStyle = "rgba(192, 132, 252, 0.25)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = ((this.phase * 90 + i * 70) % GROUND_Y);
        ctx.beginPath();
        ctx.moveTo(0, GROUND_Y - y);
        ctx.lineTo(CANVAS_W, GROUND_Y - y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
