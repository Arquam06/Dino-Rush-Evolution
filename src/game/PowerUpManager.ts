import type { PowerUpType } from "../types/game.ts";

export interface PowerUpMeta {
  type: PowerUpType;
  label: string;
  shortCode: string;
  color: string;
  duration: number; // 0 = instant effect
  description: string;
}

export const POWER_UP_META: Record<PowerUpType, PowerUpMeta> = {
  rewind_charge: {
    type: "rewind_charge",
    label: "Chrono Cell",
    shortCode: "R+",
    color: "#38e8ff",
    duration: 0,
    description: "Restores +1 Time Rewind charge immediately.",
  },
  shield: {
    type: "shield",
    label: "Energy Shield",
    shortCode: "SH",
    color: "#44e5a0",
    duration: 12,
    description: "Absorbs one collision and grants brief invulnerability.",
  },
  gravity_flip: {
    type: "gravity_flip",
    label: "Gravity Flip",
    shortCode: "GF",
    color: "#c084fc",
    duration: 6.5,
    description: "Inverts gravity to run along the upper energy rail.",
  },
  magnet: {
    type: "magnet",
    label: "Magnetic Collector",
    shortCode: "MG",
    color: "#ff7eb6",
    duration: 8.5,
    description: "Pulls nearby shards and power-ups toward your runner.",
  },
  slow_motion: {
    type: "slow_motion",
    label: "Slow Motion",
    shortCode: "SL",
    color: "#7dd3fc",
    duration: 6.0,
    description: "Slows world obstacles by 38% while keeping reaction crisp.",
  },
  double_score: {
    type: "double_score",
    label: "Double Score",
    shortCode: "×2",
    color: "#ffb347",
    duration: 8.5,
    description: "Doubles all score gain.",
  },
  phase_shift: {
    type: "phase_shift",
    label: "Phase Shift",
    shortCode: "PH",
    color: "#a78bfa",
    duration: 5.5,
    description: "Pass harmlessly through standard obstacles.",
  },
};

export const ALL_POWER_UP_TYPES: PowerUpType[] = [
  "rewind_charge",
  "shield",
  "gravity_flip",
  "magnet",
  "slow_motion",
  "double_score",
  "phase_shift",
];

export class PowerUpManager {
  public timers: Record<PowerUpType, number> = {
    rewind_charge: 0,
    shield: 0,
    gravity_flip: 0,
    magnet: 0,
    slow_motion: 0,
    double_score: 0,
    phase_shift: 0,
  };

  reset(): void {
    for (const key of ALL_POWER_UP_TYPES) {
      this.timers[key] = 0;
    }
  }

  activate(type: PowerUpType): PowerUpMeta {
    const meta = POWER_UP_META[type];
    if (meta.duration > 0) {
      this.timers[type] = meta.duration;
    }
    return meta;
  }

  consumeShield(): boolean {
    if (this.timers.shield > 0) {
      this.timers.shield = 0;
      return true;
    }
    return false;
  }

  update(dt: number): { gravityExpired: boolean } {
    const wasGravity = this.timers.gravity_flip > 0;
    for (const key of ALL_POWER_UP_TYPES) {
      if (this.timers[key] > 0) {
        this.timers[key] = Math.max(0, this.timers[key] - dt);
      }
    }
    const gravityExpired = wasGravity && this.timers.gravity_flip <= 0;
    return { gravityExpired };
  }

  isActive(type: PowerUpType): boolean {
    return this.timers[type] > 0;
  }

  getSpeedMultiplier(): number {
    return this.timers.slow_motion > 0 ? 0.62 : 1;
  }

  getScoreMultiplier(): number {
    return this.timers.double_score > 0 ? 2 : 1;
  }

  snapshot(): Record<PowerUpType, number> {
    return { ...this.timers };
  }
}
