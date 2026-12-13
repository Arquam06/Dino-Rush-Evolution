export class ComboSystem {
  public combo = 0;
  public maxComboThisRun = 0;
  public timer = 0;
  public readonly maxWindow = 4.4;
  public breakFlashTimer = 0;

  reset(): void {
    this.combo = 0;
    this.maxComboThisRun = 0;
    this.timer = 0;
    this.breakFlashTimer = 0;
  }

  restore(combo: number, timer: number): void {
    this.combo = combo;
    this.timer = timer;
  }

  getMultiplier(): number {
    // 1.0 -> 1.5 -> 2.0 -> 2.5 -> ... up to 5.0
    return Math.min(5, 1 + Math.floor(this.combo / 3) * 0.5);
  }

  getTimerRatio(): number {
    return this.combo > 0 ? Math.max(0, Math.min(1, this.timer / this.maxWindow)) : 0;
  }

  registerDodge(isNearMiss: boolean): { bonusScore: number; newCombo: number } {
    this.combo += isNearMiss ? 2 : 1;
    if (this.combo > this.maxComboThisRun) {
      this.maxComboThisRun = this.combo;
    }
    this.timer = this.maxWindow;
    const bonusScore = (isNearMiss ? 35 : 10) * this.getMultiplier();
    return { bonusScore: Math.round(bonusScore), newCombo: this.combo };
  }

  registerShard(highRisk: boolean): void {
    this.combo += highRisk ? 2 : 1;
    if (this.combo > this.maxComboThisRun) {
      this.maxComboThisRun = this.combo;
    }
    this.timer = this.maxWindow;
  }

  breakCombo(): number {
    const lost = this.combo;
    if (lost > 0) {
      this.breakFlashTimer = 0.7;
    }
    this.combo = 0;
    this.timer = 0;
    return lost;
  }

  update(dt: number): void {
    if (this.breakFlashTimer > 0) {
      this.breakFlashTimer = Math.max(0, this.breakFlashTimer - dt);
    }
    if (this.combo > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.combo = 0;
        this.timer = 0;
      }
    }
  }
}
