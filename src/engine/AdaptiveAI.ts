export interface AdaptiveTelemetry {
  recentSurvivalAvg: number;
  jumpSuccessRatio: number;
  collisionFrequency: number;
  averageMaxCombo: number;
}

interface StoredAdaptiveStats {
  runsRecorded?: number;
  avgSurvivalSec?: number;
  avgMaxCombo?: number;
  collisionRate?: number;
}

const ADAPTIVE_STORAGE_KEY = "dre_adaptive_v1";

export class AdaptiveDifficultyAI {
  private runsRecorded = 0;
  private avgSurvivalSec = 32;
  private avgMaxCombo = 4;
  private collisionRate = 0.03; // collisions per second
  private jumpAttempts = 0;
  private obstaclesCleared = 0;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = localStorage.getItem(ADAPTIVE_STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as StoredAdaptiveStats;
      this.runsRecorded = d.runsRecorded ?? 0;
      this.avgSurvivalSec = d.avgSurvivalSec ?? 32;
      this.avgMaxCombo = d.avgMaxCombo ?? 4;
      this.collisionRate = d.collisionRate ?? 0.03;
    } catch {
      // ignore
    }
  }

  private save(): void {
    try {
      localStorage.setItem(
        ADAPTIVE_STORAGE_KEY,
        JSON.stringify({
          runsRecorded: this.runsRecorded,
          avgSurvivalSec: this.avgSurvivalSec,
          avgMaxCombo: this.avgMaxCombo,
          collisionRate: this.collisionRate,
        })
      );
    } catch {
      // ignore
    }
  }

  resetRunCounters(): void {
    this.jumpAttempts = 0;
    this.obstaclesCleared = 0;
  }

  recordJump(): void {
    this.jumpAttempts += 1;
  }

  recordObstacleCleared(): void {
    this.obstaclesCleared += 1;
  }

  recordRunEnd(durationSec: number, collisionsThisRun: number, maxCombo: number): void {
    this.runsRecorded += 1;
    const alpha = 0.25;
    this.avgSurvivalSec = this.avgSurvivalSec * (1 - alpha) + durationSec * alpha;
    this.avgMaxCombo = this.avgMaxCombo * (1 - alpha) + maxCombo * alpha;
    const runCollisionRate = collisionsThisRun / Math.max(5, durationSec);
    this.collisionRate = this.collisionRate * (1 - alpha) + runCollisionRate * alpha;
    this.save();
  }

  /**
   * Computes bounded difficulty multiplier [0.80, 1.24] so skilled players get
   * engaging patterns while struggling players get fair breathing room.
   */
  getIntensityFactor(elapsedSec: number, currentCombo: number): number {
    let factor = 1.0;

    if (this.runsRecorded >= 2) {
      if (this.avgSurvivalSec > 55) factor += 0.08;
      else if (this.avgSurvivalSec < 18) factor -= 0.1;

      if (this.collisionRate > 0.055) factor -= 0.08;
      if (this.avgMaxCombo >= 10) factor += 0.06;
    }

    // Live run adaptation
    if (currentCombo >= 8) factor += 0.07;
    if (elapsedSec > 45) factor += 0.05;

    return Math.max(0.8, Math.min(1.24, factor));
  }

  /**
   * Computes guaranteed fair spawn interval in seconds based on current speed.
   * Ensures reaction + jump recovery time never drops below safe physical limits.
   */
  computeFairSpawnDelay(speed: number, elapsedSec: number, intensity: number): number {
    // At higher speed, minimum time gap must still cover jump arc + reaction (~0.66s)
    const minSafeGapSec = Math.max(0.66, 360 / speed);
    const baseMin = Math.max(minSafeGapSec, (1.28 - elapsedSec * 0.0035) / intensity);
    const baseMax = Math.max(baseMin + 0.28, (1.82 - elapsedSec * 0.0045) / intensity);
    return baseMin + Math.random() * (baseMax - baseMin);
  }

  getTelemetry(): AdaptiveTelemetry {
    const jumpRatio =
      this.jumpAttempts > 0
        ? Math.min(1, this.obstaclesCleared / Math.max(1, this.jumpAttempts))
        : 0.75;
    return {
      recentSurvivalAvg: Math.round(this.avgSurvivalSec * 10) / 10,
      jumpSuccessRatio: Math.round(jumpRatio * 100) / 100,
      collisionFrequency: Math.round(this.collisionRate * 1000) / 1000,
      averageMaxCombo: Math.round(this.avgMaxCombo * 10) / 10,
    };
  }
}
