import type { CollectibleEntity, DinoState, ObstacleEntity } from "../types/game.ts";

export interface RewindSnapshot {
  elapsed: number;
  scroll: number;
  speed: number;
  score: number;
  distance: number;
  evolutionStage: number;
  combo: number;
  comboTimer: number;
  dino: DinoState;
  obstacles: ObstacleEntity[];
  collectibles: CollectibleEntity[];
}

const MAX_SNAPSHOTS = 180; // ~6s at 30Hz
const SAMPLE_INTERVAL = 1 / 30;
const REWIND_SECONDS = 2.4;
const REWIND_PLAYBACK_DURATION = 0.52;

export class TimeRewindSystem {
  public charges = 2;
  public readonly maxCharges = 3;
  public energy = 0; // 0..1 toward next charge
  public isRewinding = false;
  public visualAlpha = 0;

  private snapshots: RewindSnapshot[] = [];
  private sampleTimer = 0;
  private playbackTimer = 0;
  private playbackFrames: RewindSnapshot[] = [];
  private targetSnapshot: RewindSnapshot | null = null;

  // Anti-score-farming guards
  private maxScoreReached = 0;
  private claimedCollectibleIds = new Set<number>();

  reset(): void {
    this.charges = 2;
    this.energy = 0;
    this.isRewinding = false;
    this.visualAlpha = 0;
    this.snapshots = [];
    this.sampleTimer = 0;
    this.playbackTimer = 0;
    this.playbackFrames = [];
    this.targetSnapshot = null;
    this.maxScoreReached = 0;
    this.claimedCollectibleIds.clear();
  }

  addCharge(amount = 1): void {
    this.charges = Math.min(this.maxCharges, this.charges + amount);
    if (this.charges >= this.maxCharges) {
      this.energy = 0;
    }
  }

  markCollectibleClaimed(id: number): boolean {
    if (this.claimedCollectibleIds.has(id)) {
      return false; // Already claimed before rewind — prevent duplicate reward
    }
    this.claimedCollectibleIds.add(id);
    return true;
  }

  recordHighWaterScore(score: number): void {
    if (score > this.maxScoreReached) {
      this.maxScoreReached = score;
    }
  }

  /**
   * Prevents rewind score-farming: passive distance/time score resumes up to
   * maxScoreReached only as normal progression, never awarding double milestone points.
   */
  getHighWaterScore(): number {
    return this.maxScoreReached;
  }

  recharge(dt: number, evolutionStage: number): void {
    if (this.charges >= this.maxCharges || this.isRewinding) return;
    const rate = evolutionStage >= 5 ? 1 / 14 : 1 / 21;
    this.energy += dt * rate;
    if (this.energy >= 1) {
      this.energy -= 1;
      this.charges = Math.min(this.maxCharges, this.charges + 1);
      if (this.charges >= this.maxCharges) {
        this.energy = 0;
      }
    }
  }

  capture(dt: number, snapshot: RewindSnapshot): void {
    if (this.isRewinding) return;
    this.sampleTimer += dt;
    if (this.sampleTimer < SAMPLE_INTERVAL) return;
    this.sampleTimer = 0;

    const cloned: RewindSnapshot = {
      ...snapshot,
      dino: { ...snapshot.dino },
      obstacles: snapshot.obstacles.map((o) => ({ ...o })),
      collectibles: snapshot.collectibles.map((c) => ({ ...c })),
    };

    this.snapshots.push(cloned);
    if (this.snapshots.length > MAX_SNAPSHOTS) {
      this.snapshots.shift();
    }
  }

  canRewind(): boolean {
    return !this.isRewinding && this.charges > 0 && this.snapshots.length >= 8;
  }

  startRewind(): boolean {
    if (!this.canRewind()) return false;
    const stepsBack = Math.min(
      this.snapshots.length - 1,
      Math.round(REWIND_SECONDS / SAMPLE_INTERVAL)
    );
    if (stepsBack < 4) return false;

    const splitIdx = this.snapshots.length - 1 - stepsBack;
    this.playbackFrames = this.snapshots.slice(splitIdx).reverse();
    this.targetSnapshot = this.snapshots[splitIdx];
    this.snapshots = this.snapshots.slice(0, splitIdx + 1);

    this.charges -= 1;
    this.isRewinding = true;
    this.playbackTimer = 0;
    this.visualAlpha = 1;
    return true;
  }

  /**
   * Advances cinematic rewind playback.
   * Returns an intermediate snapshot while playing, or `{ done: true, finalSnapshot }`.
   */
  stepRewind(dt: number): { frame: RewindSnapshot | null; done: boolean } {
    if (!this.isRewinding || !this.targetSnapshot) {
      return { frame: null, done: true };
    }

    this.playbackTimer += dt;
    const progress = Math.min(1, this.playbackTimer / REWIND_PLAYBACK_DURATION);
    this.visualAlpha = 1 - progress * 0.25;

    const frameIdx = Math.min(
      this.playbackFrames.length - 1,
      Math.floor(progress * (this.playbackFrames.length - 1))
    );
    const frame = this.playbackFrames[frameIdx] ?? this.targetSnapshot;

    if (progress >= 1) {
      this.isRewinding = false;
      this.visualAlpha = 0;
      const finalSnapshot = this.targetSnapshot;
      this.targetSnapshot = null;
      this.playbackFrames = [];
      return { frame: finalSnapshot, done: true };
    }

    return { frame, done: false };
  }
}
