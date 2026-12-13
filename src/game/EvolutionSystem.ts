import { EVOLUTION_STAGES } from "./constants.ts";
import type { EvolutionStage } from "../types/game.ts";

const EVO_STORAGE_KEY = "dre_evolution_v1";

export interface EvolutionProgress {
  highestStageUnlocked: number;
  totalEvolutions: number;
  unlockedStageIds: string[];
}

export class EvolutionSystem {
  public currentStage = 1;
  public progress: EvolutionProgress;
  public animationTimer = 0;

  constructor() {
    this.progress = this.loadProgress();
  }

  private loadProgress(): EvolutionProgress {
    const fallback: EvolutionProgress = {
      highestStageUnlocked: 1,
      totalEvolutions: 0,
      unlockedStageIds: [EVOLUTION_STAGES[0].id],
    };
    try {
      const raw = localStorage.getItem(EVO_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<EvolutionProgress>;
      return {
        highestStageUnlocked: Math.max(1, parsed.highestStageUnlocked ?? 1),
        totalEvolutions: parsed.totalEvolutions ?? 0,
        unlockedStageIds: Array.isArray(parsed.unlockedStageIds)
          ? parsed.unlockedStageIds
          : fallback.unlockedStageIds,
      };
    } catch {
      return fallback;
    }
  }

  private saveProgress(): void {
    try {
      localStorage.setItem(EVO_STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      // ignore storage failure
    }
  }

  resetRun(startingStage = 1): void {
    this.currentStage = startingStage;
    this.animationTimer = 0;
  }

  getStageMeta(stage = this.currentStage): EvolutionStage {
    return EVOLUTION_STAGES.find((s) => s.stage === stage) ?? EVOLUTION_STAGES[0];
  }

  getNextStageMeta(): EvolutionStage | null {
    return EVOLUTION_STAGES.find((s) => s.stage === this.currentStage + 1) ?? null;
  }

  /**
   * Checks if score crossed an evolution threshold.
   * Returns newly unlocked EvolutionStage if an evolution occurred.
   */
  update(dt: number, score: number, thresholdMultiplier = 1): EvolutionStage | null {
    if (this.animationTimer > 0) {
      this.animationTimer = Math.max(0, this.animationTimer - dt);
    }

    let targetStage = 1;
    for (let i = 0; i < EVOLUTION_STAGES.length; i++) {
      if (score >= EVOLUTION_STAGES[i].scoreThreshold * thresholdMultiplier) {
        targetStage = EVOLUTION_STAGES[i].stage;
      }
    }

    if (targetStage > this.currentStage) {
      this.currentStage = targetStage;
      this.animationTimer = 1.15;
      const meta = this.getStageMeta(targetStage);

      if (targetStage > this.progress.highestStageUnlocked) {
        this.progress.highestStageUnlocked = targetStage;
      }
      if (!this.progress.unlockedStageIds.includes(meta.id)) {
        this.progress.unlockedStageIds.push(meta.id);
      }
      this.progress.totalEvolutions += 1;
      this.saveProgress();

      return meta;
    }
    return null;
  }
}
