import { CANVAS_W, GROUND_Y } from "./constants.ts";
import { rectsIntersect } from "../engine/Collision.ts";
import type { Rect } from "../types/game.ts";

export type BossAttackPattern = "plasma_barrage" | "laser_sweep" | "seismic_leap";

export interface BossProjectile {
  kind: "plasma" | "beam" | "shockwave";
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

export class BossDirector {
  public active = false;
  public bossX = CANVAS_W - 145;
  public bossY = GROUND_Y - 135;
  public hp = 100;
  public readonly maxHp = 100;
  public escapePhase = false;
  public escapeTimer = 0;
  public victory = false;
  public attackLabel: string | null = null;
  public projectiles: BossProjectile[] = [];
  public animPhase = 0;

  private attackCooldown = 3.2;
  private patternIndex = 0;

  reset(enabled: boolean): void {
    this.active = enabled;
    this.bossX = CANVAS_W - 150;
    this.bossY = GROUND_Y - 138;
    this.hp = this.maxHp;
    this.escapePhase = false;
    this.escapeTimer = 0;
    this.victory = false;
    this.attackLabel = enabled ? "CHRONO-TITAN REX APPROACHING" : null;
    this.projectiles = [];
    this.attackCooldown = 2.6;
    this.patternIndex = 0;
    this.animPhase = 0;
  }

  damageBoss(amount: number): void {
    if (!this.active || this.escapePhase) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) {
      this.enterEscapeSequence();
    }
  }

  private enterEscapeSequence(): void {
    this.escapePhase = true;
    this.escapeTimer = 11.5;
    this.attackLabel = "FINAL ESCAPE: REACH THE HYPER-GATE!";
  }

  update(
    dt: number,
    onAttackTelegraph?: (label: string) => void,
    onBossDefeated?: () => void
  ): void {
    if (!this.active) return;
    this.animPhase += dt;

    // Boss slowly loses stability over time as runner endures waves
    if (!this.escapePhase) {
      this.hp = Math.max(0, this.hp - dt * 1.65);
      this.bossY = GROUND_Y - 138 + Math.sin(this.animPhase * 4) * 6;
      if (this.hp <= 0) {
        this.enterEscapeSequence();
        onAttackTelegraph?.(this.attackLabel!);
      }
    } else {
      // Final Escape Sequence: boss lunges closer & fires rapid sweeps until timer hits 0
      this.escapeTimer -= dt;
      this.bossX = CANVAS_W - 140 + Math.sin(this.animPhase * 6) * 24;
      if (this.escapeTimer <= 0 && !this.victory) {
        this.victory = true;
        this.active = false;
        this.projectiles = [];
        onBossDefeated?.();
        return;
      }
    }

    // Attack cadence
    this.attackCooldown -= dt;
    if (this.attackCooldown <= 0) {
      const patterns: BossAttackPattern[] = [
        "plasma_barrage",
        "laser_sweep",
        "seismic_leap",
      ];
      const pattern = patterns[this.patternIndex % patterns.length];
      this.patternIndex += 1;
      this.launchPattern(pattern);
      this.attackCooldown = this.escapePhase ? 2.1 : 3.4;
      onAttackTelegraph?.(this.attackLabel!);
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.warnTimer > 0) {
        p.warnTimer -= dt;
        if (p.warnTimer <= 0) {
          p.armed = true;
        }
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.activeTimer -= dt;
      }
      if (p.activeTimer <= 0 || p.x + p.w < -80) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private launchPattern(pattern: BossAttackPattern): void {
    if (pattern === "plasma_barrage") {
      this.attackLabel = "BOSS: PLASMA BARRAGE";
      const lanes = [GROUND_Y - 46, GROUND_Y - 118];
      lanes.forEach((laneY, idx) => {
        this.projectiles.push({
          kind: "plasma",
          x: this.bossX - 20,
          y: laneY,
          w: 28,
          h: 22,
          vx: -540,
          vy: 0,
          warnTimer: 0.55 + idx * 0.28,
          activeTimer: 2.5,
          armed: false,
        });
      });
    } else if (pattern === "laser_sweep") {
      this.attackLabel = "BOSS: HYPER-LASER SWEEP";
      const highBeam = Math.random() < 0.45;
      const beamY = highBeam ? GROUND_Y - 116 : GROUND_Y - 44;
      this.projectiles.push({
        kind: "beam",
        x: 0,
        y: beamY,
        w: this.bossX,
        h: 24,
        vx: 0,
        vy: 0,
        warnTimer: 1.05,
        activeTimer: 0.42,
        armed: false,
      });
    } else {
      this.attackLabel = "BOSS: SEISMIC SHOCKWAVE";
      this.projectiles.push({
        kind: "shockwave",
        x: this.bossX - 24,
        y: GROUND_Y - 38,
        w: 36,
        h: 38,
        vx: -620,
        vy: 0,
        warnTimer: 0.65,
        activeTimer: 2.3,
        armed: false,
      });
    }
  }

  checkPlayerHit(playerBox: Rect): boolean {
    if (!this.active) return false;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.armed) continue;
      if (rectsIntersect(playerBox, { x: p.x + 3, y: p.y + 3, w: p.w - 6, h: p.h - 4 })) {
        return true;
      }
    }
    return false;
  }
}
