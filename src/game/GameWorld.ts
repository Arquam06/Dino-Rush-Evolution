import { SoundEngine } from "../audio/SoundEngine.ts";
import { AdaptiveDifficultyAI } from "../engine/AdaptiveAI.ts";
import { isNearMiss, rectsIntersect, shrinkRect } from "../engine/Collision.ts";
import { EchoRecorder, type EchoReplaySample } from "../engine/EchoRecorder.ts";
import { ObjectPool } from "../engine/Pool.ts";
import { TimeRewindSystem } from "../engine/TimeRewind.ts";
import type { FloatingCallout, Renderer } from "../render/Renderer.ts";
import type {
  CollectibleEntity,
  EnvironmentId,
  GameHUDState,
  GameModeId,
  GameStatus,
  ObstacleEntity,
  ParticleEntity,
  PowerUpType,
  RemoteRivalState,
  SettingsState,
} from "../types/game.ts";
import { BossDirector } from "./BossDirector.ts";
import { ComboSystem } from "./ComboSystem.ts";
import { ENVIRONMENTS, GROUND_Y, PHYSICS, TRAIL_STYLES } from "./constants.ts";
import { DinoEntity } from "./DinoEntity.ts";
import { EventDirector } from "./EventDirector.ts";
import { EvolutionSystem } from "./EvolutionSystem.ts";
import { ObstacleManager } from "./ObstacleManager.ts";
import { PowerUpManager } from "./PowerUpManager.ts";

export interface RunSummary {
  score: number;
  distance: number;
  shardsCollected: number;
  powerUpsCollected: number;
  maxCombo: number;
  highestEvolution: number;
  rewindsUsed: number;
  bossDefeated: boolean;
  environmentsVisited: EnvironmentId[];
  durationSec: number;
  mode: GameModeId;
  environment: EnvironmentId;
}

export interface GameWorldCallbacks {
  onHudUpdate: (hud: GameHUDState) => void;
  onGameOver: (summary: RunSummary) => void;
}

export const ENV_CYCLE_ORDER: EnvironmentId[] = [
  "ancient_lost_world",
  "cyber_jungle",
  "volcanic_wasteland",
  "frozen_planet",
  "abandoned_future_city",
];

const STORAGE_BEST_KEY = "dr_best";
const STORAGE_SKIN_KEY = "dr_char";

export class GameWorld {
  public readonly dino = new DinoEntity();
  public readonly evolution = new EvolutionSystem();
  public readonly rewind = new TimeRewindSystem();
  public readonly echo = new EchoRecorder();
  public readonly combo = new ComboSystem();
  public readonly adaptiveAI = new AdaptiveDifficultyAI();
  public readonly powerUps = new PowerUpManager();
  public readonly events = new EventDirector();
  public readonly boss = new BossDirector();
  private readonly obstacleManager = new ObstacleManager();

  public status: GameStatus = "menu";
  public mode: GameModeId = "classic";
  public environment: EnvironmentId = "ancient_lost_world";
  public rotateEnvironments = true;
  public skinId: string;
  public trailId = "ion_cyan";

  private readonly renderer: Renderer;
  private readonly sound: SoundEngine;
  private readonly callbacks: GameWorldCallbacks;
  private settings: SettingsState;

  private readonly obstacles = new ObjectPool<ObstacleEntity>(
    () => ({
      active: false,
      id: 0,
      kind: "monolith",
      behavior: "static",
      x: 0,
      y: 0,
      w: 32,
      h: 52,
      baseY: 0,
      vx: 0,
      vy: 0,
      phase: 0,
      warnTimer: 0,
      warnDuration: 0,
      armed: true,
      reacted: false,
      passed: false,
      nearMissAwarded: false,
      phaseable: true,
      color: "#1b3e4c",
      accent: "#38e8ff",
      laneTargetY: 0,
    }),
    42
  );

  private readonly collectibles = new ObjectPool<CollectibleEntity>(
    () => ({
      active: false,
      id: 0,
      kind: "shard",
      x: 0,
      y: 0,
      r: 10,
      phase: 0,
      highRisk: false,
      value: 25,
    }),
    56
  );

  private readonly particles = new ObjectPool<ParticleEntity>(
    () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.5,
      size: 2,
      color: "#38e8ff",
      glow: true,
      gravity: 350,
    }),
    220
  );

  private callouts: FloatingCallout[] = [];
  private rivals: RemoteRivalState[] = [];
  private rafId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private scroll = 0;
  private speed = PHYSICS.baseSpeed;
  private score = 0;
  private bestScore = 0;
  private distance = 0;
  private shardsCollected = 0;
  private powerUpsCollected = 0;
  private collisionsThisRun = 0;
  private rewindsUsed = 0;
  private bossDefeated = false;
  private spawnTimer = 0;
  private nextSpawnDelay = 1.05;
  private nextEntityId = 1;
  private shake = 0;
  private crashTimer = 0;
  private trailSpawnTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private currentEchoSample: EchoReplaySample | null = null;

  // Environment cycling & smooth transition state
  private envTimer = 0;
  private nextEnvId: EnvironmentId | null = null;
  private envTransition = 0;
  private visitedEnvs = new Set<EnvironmentId>();

  // Time Attack timer
  private timeRemaining: number | null = null;

  constructor(
    renderer: Renderer,
    sound: SoundEngine,
    settings: SettingsState,
    callbacks: GameWorldCallbacks
  ) {
    this.renderer = renderer;
    this.sound = sound;
    this.settings = { ...settings };
    this.callbacks = callbacks;

    this.bestScore = Number(this.safeRead(STORAGE_BEST_KEY, "0")) || 0;
    this.skinId = this.safeRead(STORAGE_SKIN_KEY, "rex") || "rex";

    this.emitHud();
    this.renderOnce();
  }

  private safeRead(key: string, fallback: string): string {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  }

  private safeWrite(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore storage errors
    }
  }

  setBestScore(best: number): void {
    if (best > this.bestScore) {
      this.bestScore = best;
      this.safeWrite(STORAGE_BEST_KEY, String(best));
      this.emitHud();
    }
  }

  setSkin(skinId: string): void {
    this.skinId = skinId;
    this.safeWrite(STORAGE_SKIN_KEY, skinId);
    if (this.status === "menu") {
      this.renderOnce();
    }
  }

  setTrail(trailId: string): void {
    this.trailId = trailId;
  }

  setMode(mode: GameModeId): void {
    this.mode = mode;
    this.emitHud();
  }

  setEnvironment(envId: EnvironmentId, lockSingle = false): void {
    this.environment = envId;
    this.rotateEnvironments = !lockSingle;
    this.nextEnvId = null;
    this.envTransition = 0;
    this.emitHud();
    if (this.status === "menu") {
      this.renderOnce();
    }
  }

  setRivals(rivals: RemoteRivalState[]): void {
    this.rivals = rivals;
  }

  updateSettings(next: SettingsState): void {
    this.settings = { ...next };
    this.sound.updateSettings(next);
  }

  private showToast(msg: string, duration = 2.0): void {
    this.toastText = msg;
    this.toastTimer = duration;
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  startRun(): void {
    cancelAnimationFrame(this.rafId);
    this.obstacles.releaseAll();
    this.collectibles.releaseAll();
    this.particles.releaseAll();
    this.callouts = [];

    this.evolution.resetRun(1);
    this.dino.reset(1);
    this.rewind.reset();
    this.combo.reset();
    this.powerUps.reset();
    this.events.reset();
    this.boss.reset(this.mode === "boss_chase");
    this.adaptiveAI.resetRunCounters();
    this.echo.startRecording(this.mode === "echo_challenge");

    this.elapsed = 0;
    this.scroll = 0;
    this.speed =
      this.mode === "time_attack"
        ? PHYSICS.baseSpeed * 1.15
        : this.mode === "daily_challenge"
          ? PHYSICS.baseSpeed * 1.12
          : this.mode === "evolution_challenge"
            ? PHYSICS.baseSpeed * 1.08
            : PHYSICS.baseSpeed;
    if (this.mode === "daily_challenge") {
      const dayNum = Math.floor(Date.now() / 86400000);
      this.environment = ENV_CYCLE_ORDER[dayNum % ENV_CYCLE_ORDER.length];
      this.rotateEnvironments = true;
    }
    this.score = 0;
    this.distance = 0;
    this.shardsCollected = 0;
    this.powerUpsCollected = 0;
    this.collisionsThisRun = 0;
    this.rewindsUsed = 0;
    this.bossDefeated = false;
    this.spawnTimer = 0;
    this.nextSpawnDelay = 1.0;
    this.shake = 0;
    this.crashTimer = 0;
    this.toastText = null;
    this.toastTimer = 0;
    this.currentEchoSample = null;
    this.envTimer = 0;
    this.nextEnvId = null;
    this.envTransition = 0;
    this.visitedEnvs = new Set([this.environment]);
    this.timeRemaining = this.mode === "time_attack" ? 90 : null;

    this.status = "running";
    this.sound.startAmbient(ENVIRONMENTS[this.environment].ambientBaseHz);

    if (this.mode === "boss_chase") {
      this.showToast("CHRONO-TITAN REX DETECTED — SURVIVE TO REACH HYPER-GATE!", 2.8);
    } else if (this.mode === "daily_challenge") {
      this.showToast(`DAILY CHALLENGE: ${ENVIRONMENTS[this.environment].name.toUpperCase()} (+150 XP)`, 2.5);
    } else if (this.mode === "time_attack") {
      this.showToast("TIME ATTACK: 90 SECONDS ON THE CLOCK!", 2.2);
    } else if (this.mode === "evolution_challenge") {
      this.showToast("EVOLUTION CHALLENGE: ACCELERATED MUTATION RATE!", 2.2);
    } else if (this.mode === "echo_challenge") {
      this.showToast(
        this.echo.hasGhost() ? "ECHO CHALLENGE: BEAT YOUR BEST GHOST!" : "RECORDING FIRST ECHO BASELINE!",
        2.2
      );
    }

    this.emitHud();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  pause(): void {
    if (this.status !== "running") return;
    this.status = "paused";
    cancelAnimationFrame(this.rafId);
    this.sound.stopAmbient();
    this.emitHud();
  }

  resume(): void {
    if (this.status !== "paused") return;
    this.status = "running";
    this.sound.startAmbient(ENVIRONMENTS[this.environment].ambientBaseHz);
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  returnToMenu(): void {
    cancelAnimationFrame(this.rafId);
    this.status = "menu";
    this.sound.stopAmbient();
    this.evolution.resetRun(1);
    this.dino.reset(1);
    this.powerUps.reset();
    this.events.reset();
    this.boss.reset(false);
    this.obstacles.releaseAll();
    this.collectibles.releaseAll();
    this.callouts = [];
    this.currentEchoSample = null;
    this.timeRemaining = null;
    this.emitHud();
    this.renderOnce();
  }

  onJumpPress(): void {
    if (this.status === "menu") {
      this.startRun();
      return;
    }
    if (this.status === "running") {
      this.adaptiveAI.recordJump();
      this.dino.requestJump();
    }
  }

  onJumpRelease(): void {
    this.dino.releaseJump();
  }

  onDuckChange(active: boolean): void {
    this.dino.setDuck(active);
  }

  onDashPress(): void {
    if (this.status !== "running") return;
    if (this.dino.triggerDash()) {
      this.sound.playDash();
      this.burstParticles(this.dino.state.x + 20, this.dino.state.y + 30, "#ffb347", 14);
      this.addCallout(this.dino.state.x + 26, this.dino.state.y - 12, "PHASE SURGE!", "#ffb347");
    }
  }

  onRewindPress(): void {
    if (this.status !== "running") return;
    if (this.rewind.startRewind()) {
      this.status = "rewinding";
      this.rewindsUsed += 1;
      this.sound.playRewind();
      this.showToast("CHRONO REWIND ACTIVATED", 1.4);
      this.emitHud();
    }
  }

  private loop = (now: number): void => {
    if (
      this.status !== "running" &&
      this.status !== "rewinding" &&
      this.status !== "crashing"
    ) {
      return;
    }
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.035);

    if (this.status === "rewinding") {
      this.updateRewind(dt);
    } else if (this.status === "crashing") {
      this.updateCrash(dt);
    } else {
      this.update(dt);
    }
    this.renderOnce();

    if (
      this.status === "running" ||
      this.status === "rewinding" ||
      this.status === "crashing"
    ) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private updateCrash(dt: number): void {
    this.elapsed += dt;
    this.crashTimer -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 22 * dt);

    this.particles.forEachActive((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.life <= 0) this.particles.release(p);
    });

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y -= 36 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }

    if (this.crashTimer <= 0) {
      this.handleGameOver();
    }
  }

  private updateRewind(dt: number): void {
    const step = this.rewind.stepRewind(dt);
    if (step.frame) {
      this.applySnapshot(step.frame);
    }
    if (step.done) {
      this.status = "running";
      this.dino.state.invulnTimer = 0.75;
      this.echo.trimToElapsed(this.elapsed);
      this.burstParticles(this.dino.state.x + 26, this.dino.state.y + 28, "#38e8ff", 18);
    }
    this.emitHud();
  }

  private applySnapshot(snap: ReturnType<TimeRewindSystem["stepRewind"]>["frame"]): void {
    if (!snap) return;
    this.elapsed = snap.elapsed;
    this.scroll = snap.scroll;
    this.speed = snap.speed;
    this.score = snap.score;
    this.distance = snap.distance;
    this.dino.state = { ...snap.dino };
    this.evolution.currentStage = snap.evolutionStage;
    this.combo.restore(snap.combo, snap.comboTimer);

    this.obstacles.releaseAll();
    for (let i = 0; i < snap.obstacles.length; i++) {
      const src = snap.obstacles[i];
      this.obstacles.acquire((o) => {
        Object.assign(o, src);
      });
    }

    this.collectibles.releaseAll();
    for (let i = 0; i < snap.collectibles.length; i++) {
      const src = snap.collectibles[i];
      this.collectibles.acquire((c) => {
        Object.assign(c, src);
      });
    }

    this.currentEchoSample = this.echo.sampleAt(this.elapsed, this.score);
  }

  private update(dt: number): void {
    const stageMeta = this.evolution.getStageMeta();
    this.elapsed += dt;

    // Time Attack Countdown
    if (this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.showToast("TIME UP — SPRINT COMPLETE!", 2.0);
        this.handleGameOver();
        return;
      }
    }

    // Smooth Environment Transition Cycle
    if (this.rotateEnvironments) {
      this.envTimer += dt;
      if (!this.nextEnvId && this.envTimer >= 32) {
        const idx = ENV_CYCLE_ORDER.indexOf(this.environment);
        this.nextEnvId = ENV_CYCLE_ORDER[(idx + 1) % ENV_CYCLE_ORDER.length];
        this.envTransition = 0;
        this.showToast(`ENTERING ${ENVIRONMENTS[this.nextEnvId].name.toUpperCase()}`, 2.2);
      }
      if (this.nextEnvId) {
        this.envTransition += dt * 0.42;
        if (this.envTransition >= 1) {
          this.environment = this.nextEnvId;
          this.visitedEnvs.add(this.environment);
          this.sound.setAmbientFrequency(ENVIRONMENTS[this.environment].ambientBaseHz);
          this.nextEnvId = null;
          this.envTransition = 0;
          this.envTimer = 0;
        }
      }
    }

    // Power-Ups & Modifiers
    const powerTick = this.powerUps.update(dt);
    if (powerTick.gravityExpired) {
      this.dino.state.gravityInverted = false;
      this.dino.state.invulnTimer = Math.max(this.dino.state.invulnTimer, 0.55);
      this.showToast("GRAVITY NORMALIZED", 1.2);
    }
    this.dino.state.gravityInverted = this.powerUps.isActive("gravity_flip");

    this.speed = Math.min(PHYSICS.maxSpeed, this.speed + PHYSICS.accelPerSec * dt);
    const effectiveSpeed =
      this.speed *
      stageMeta.speedBonus *
      this.powerUps.getSpeedMultiplier() *
      this.events.getSpeedMultiplier();

    this.scroll += effectiveSpeed * dt;
    this.distance += (effectiveSpeed * dt) / 18;

    const scoreMult = this.combo.getMultiplier() * this.powerUps.getScoreMultiplier();
    this.score += dt * (effectiveSpeed / PHYSICS.baseSpeed) * 18 * scoreMult;
    this.rewind.recordHighWaterScore(this.score);

    this.combo.update(dt);
    this.rewind.recharge(dt, this.evolution.currentStage);
    this.renderer.updateAmbient(dt, effectiveSpeed);

    // Environmental Events (disabled during Boss Chase final escape so patterns stay crisp)
    if (!this.boss.escapePhase) {
      this.events.update(dt, effectiveSpeed, this.elapsed, (warn) => {
        this.sound.playWarning();
        this.showToast(warn, 2.0);
      });
    }

    // Boss Chase Director
    if (this.mode === "boss_chase") {
      this.boss.update(
        dt,
        (label) => {
          this.sound.playWarning();
          this.showToast(label, 1.8);
        },
        () => {
          this.bossDefeated = true;
          this.score += 1200;
          this.sound.playEvolution();
          this.showToast("HYPER-GATE REACHED! BOSS ESCAPED (+1200)", 3.0);
          this.handleGameOver();
        }
      );
      if (this.status !== "running") return;
    }

    // Evolution Check
    const evoThresholdMult = this.mode === "evolution_challenge" ? 0.55 : 1;
    const newlyEvolved = this.evolution.update(dt, this.score, evoThresholdMult);
    if (newlyEvolved) {
      this.dino.setEvolutionStage(newlyEvolved.stage);
      this.sound.playEvolution();
      this.shake = this.settings.reducedShake ? 2 : 7;
      this.showToast(
        `EVOLVED: ${newlyEvolved.name.toUpperCase()} — ${newlyEvolved.abilityName}!`,
        2.8
      );
      this.addCallout(
        this.dino.state.x + 28,
        this.dino.state.y - 18,
        `EVOLUTION STAGE ${newlyEvolved.stage}!`,
        newlyEvolved.accentColor
      );
      this.burstParticles(
        this.dino.state.x + 28,
        this.dino.state.y + 30,
        newlyEvolved.accentColor,
        26
      );
    }

    // Trail particles (reduced cadence in performance graphics mode)
    this.trailSpawnTimer += dt;
    const trailInterval = this.settings.graphicsQuality === "high" ? 0.03 : 0.075;
    if (this.trailSpawnTimer >= trailInterval) {
      this.trailSpawnTimer = 0;
      const trail = TRAIL_STYLES.find((t) => t.id === this.trailId) ?? TRAIL_STYLES[0];
      this.spawnParticle(
        this.dino.state.x + 8,
        this.dino.state.y + this.dino.state.h * (this.dino.state.ducking ? 0.72 : 0.65),
        -effectiveSpeed * 0.25 + (Math.random() - 0.5) * 40,
        (Math.random() - 0.5) * 35,
        0.35,
        2.6,
        Math.random() > 0.4 ? trail.colorA : trail.colorB,
        true,
        0
      );
    }

    this.dino.update(
      dt,
      effectiveSpeed,
      (isAir) => {
        this.sound.playJump(isAir);
        this.burstParticles(
          this.dino.state.x + 24,
          GROUND_Y - 4,
          isAir ? "#44e5a0" : "#38e8ff",
          8
        );
      },
      (impact, triggeredSlam) => {
        if (impact > 240) {
          this.sound.playLand();
          this.burstParticles(this.dino.state.x + 24, GROUND_Y - 2, "#89d2dc", 6);
        }
        if (triggeredSlam && this.evolution.currentStage >= 4) {
          this.triggerSeismicSlam();
        }
      },
      this.events.getGravityMultiplier()
    );

    // Record Echo & sample ghost
    this.echo.record(dt, this.elapsed, this.dino.state, this.score);
    this.currentEchoSample = this.echo.sampleAt(this.elapsed, this.score);

    // Fair Adaptive Spawning (slightly lighter during Boss Chase)
    const intensity =
      this.adaptiveAI.getIntensityFactor(this.elapsed, this.combo.combo) *
      (this.mode === "boss_chase" ? 0.82 : 1);
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.nextSpawnDelay) {
      this.obstacleManager.spawnWave(this.obstacles, this.collectibles, {
        elapsed: this.elapsed,
        speed: effectiveSpeed,
        intensity,
        environment: this.environment,
        nextId: () => this.nextEntityId++,
      });
      this.spawnTimer = 0;
      this.nextSpawnDelay = this.adaptiveAI.computeFairSpawnDelay(
        effectiveSpeed,
        this.elapsed,
        intensity
      );
    }

    // Update obstacles, near misses & collision
    const playerBox = shrinkRect(this.dino.getHitbox(), 4, 4);
    const isPhasing =
      this.dino.state.dashTimer > 0 || this.powerUps.isActive("phase_shift");
    let collided = false;

    this.obstacles.forEachActive((obs) => {
      this.obstacleManager.updateObstacle(obs, dt, effectiveSpeed, this.dino.state);

      const obsBox = shrinkRect({ x: obs.x, y: obs.y, w: obs.w, h: obs.h }, 5, 4);
      const canCollide =
        obs.armed && this.dino.state.invulnTimer <= 0 && !(isPhasing && obs.phaseable);

      if (canCollide && rectsIntersect(playerBox, obsBox)) {
        if (this.powerUps.consumeShield()) {
          this.dino.state.invulnTimer = 0.9;
          this.sound.playShieldBreak();
          this.burstParticles(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, "#44e5a0", 16);
          this.obstacles.release(obs);
          this.showToast("ENERGY SHIELD ABSORBED HIT!", 1.4);
          return;
        }
        collided = true;
      } else if (!obs.nearMissAwarded && canCollide && isNearMiss(playerBox, obsBox, 22)) {
        obs.nearMissAwarded = true;
        const { bonusScore, newCombo } = this.combo.registerDodge(true);
        const totalBonus = bonusScore * this.powerUps.getScoreMultiplier();
        if (this.score >= this.rewind.getHighWaterScore() - 20) {
          this.score += totalBonus;
        }
        this.sound.playCombo(newCombo);
        this.addCallout(
          this.dino.state.x + 36,
          this.dino.state.y - 12,
          `NEAR MISS +${totalBonus}`,
          "#ffb347"
        );
      }

      if (!obs.passed && obs.x + obs.w < this.dino.state.x) {
        obs.passed = true;
        this.adaptiveAI.recordObstacleCleared();
        if (!obs.nearMissAwarded) {
          const { bonusScore } = this.combo.registerDodge(false);
          if (this.score >= this.rewind.getHighWaterScore() - 20) {
            this.score += bonusScore * this.powerUps.getScoreMultiplier();
          }
        }
      }

      if (obs.x + obs.w < -60) {
        this.obstacles.release(obs);
      }
    });

    // Check Environmental Event & Boss Hazards
    if (!collided && this.dino.state.invulnTimer <= 0 && !isPhasing) {
      if (this.events.checkPlayerCollision(playerBox) || this.boss.checkPlayerHit(playerBox)) {
        if (this.powerUps.consumeShield()) {
          this.dino.state.invulnTimer = 0.9;
          this.sound.playShieldBreak();
          this.showToast("ENERGY SHIELD BLOCKED HAZARD!", 1.4);
        } else {
          collided = true;
        }
      }
    }

    if (collided) {
      this.collisionsThisRun += 1;
      const lostCombo = this.combo.breakCombo();
      if (lostCombo >= 3) {
        this.addCallout(
          this.dino.state.x + 28,
          this.dino.state.y - 20,
          `COMBO ×${lostCombo} SHATTERED!`,
          "#ff5a6e"
        );
      }
      if (this.rewind.canRewind()) {
        this.sound.playShieldBreak();
        this.shake = this.settings.reducedShake ? 3 : 9;
        this.onRewindPress();
        this.showToast("CHRONO-SAVE TRIGGERED! (-1 CHARGE)", 1.9);
        return;
      }
      this.beginCrash();
      return;
    }

    // Collectibles & Magnetic Pull
    const dcx = this.dino.state.x + this.dino.state.w * 0.5;
    const dcy = this.dino.state.y + this.dino.state.h * 0.5;
    const magnetOn = this.powerUps.isActive("magnet");

    this.collectibles.forEachActive((item) => {
      item.x -= effectiveSpeed * dt;
      item.phase += dt * 5;

      const dx = dcx - item.x;
      const dy = dcy - item.y;
      const dist = Math.hypot(dx, dy);

      if (magnetOn && dist < 260) {
        item.x += dx * dt * 4.2;
        item.y += dy * dt * 4.2;
      }

      if (dist < 36) {
        const freshReward = this.rewind.markCollectibleClaimed(item.id);
        if (item.kind === "powerup" && item.powerType) {
          if (freshReward) {
            this.activatePowerUp(item.powerType, item.x, item.y);
          }
        } else {
          if (freshReward) {
            this.combo.registerShard(item.highRisk);
            const pts = Math.round(item.value * scoreMult);
            this.score += pts;
            this.shardsCollected += 1;
            if (this.mode === "time_attack") {
              this.timeRemaining = (this.timeRemaining ?? 0) + (item.highRisk ? 2.5 : 1.0);
            }
            if (this.mode === "boss_chase") {
              this.boss.damageBoss(item.highRisk ? 8 : 4);
            }
            this.sound.playCollect(item.highRisk);
            this.addCallout(
              item.x,
              item.y - 12,
              item.highRisk ? `HIGH RISK +${pts}` : `+${pts}`,
              item.highRisk ? "#ffb347" : "#44e5a0"
            );
          }
          this.burstParticles(item.x, item.y, item.highRisk ? "#ffb347" : "#44e5a0", 10);
        }
        this.collectibles.release(item);
      } else if (item.x < -40) {
        this.collectibles.release(item);
      }
    });

    // Update particles & floating callouts
    this.particles.forEachActive((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.life <= 0) {
        this.particles.release(p);
      }
    });

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      c.y -= 36 * dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
      }
    }

    if (this.shake > 0) this.shake = Math.max(0, this.shake - 38 * dt);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    // Snapshot for Time Rewind
    this.rewind.capture(dt, {
      elapsed: this.elapsed,
      scroll: this.scroll,
      speed: this.speed,
      score: this.score,
      distance: this.distance,
      evolutionStage: this.evolution.currentStage,
      combo: this.combo.combo,
      comboTimer: this.combo.timer,
      dino: this.dino.state,
      obstacles: this.obstacles.getActive(),
      collectibles: this.collectibles.getActive(),
    });

    this.emitHud();
  }

  private activatePowerUp(type: PowerUpType, x: number, y: number): void {
    const meta = this.powerUps.activate(type);
    this.powerUpsCollected += 1;
    this.sound.playPowerUp();
    this.burstParticles(x, y, meta.color, 16);
    this.showToast(`${meta.label.toUpperCase()} ACTIVE!`, 1.8);
    this.addCallout(x, y - 14, meta.label.toUpperCase(), meta.color);

    if (type === "rewind_charge") {
      this.rewind.addCharge(1);
    } else if (type === "gravity_flip") {
      this.dino.state.gravityInverted = true;
      this.dino.state.invulnTimer = Math.max(this.dino.state.invulnTimer, 0.5);
    }
  }

  private triggerSeismicSlam(): void {
    const px = this.dino.state.x + this.dino.state.w * 0.5;
    let shattered = 0;
    this.obstacles.forEachActive((obs) => {
      if (Math.abs(obs.x - px) < 210) {
        this.burstParticles(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, "#ff6b57", 14);
        this.obstacles.release(obs);
        shattered += 1;
      }
    });
    if (shattered > 0) {
      this.shake = this.settings.reducedShake ? 2 : 7;
      this.score += shattered * 60;
      if (this.mode === "boss_chase") {
        this.boss.damageBoss(shattered * 8);
      }
      this.addCallout(px + 30, this.dino.state.y - 16, `SEISMIC SLAM ×${shattered}!`, "#ff6b57");
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    size: number,
    color: string,
    glow: boolean,
    gravity: number
  ): void {
    this.particles.acquire((p) => {
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.life = life;
      p.maxLife = life;
      p.size = size;
      p.color = color;
      p.glow = glow;
      p.gravity = gravity;
    });
  }

  private burstParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = 60 + Math.random() * 190;
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * mag,
        Math.sin(angle) * mag - 50,
        0.45 + Math.random() * 0.25,
        2 + Math.random() * 2.5,
        color,
        true,
        420
      );
    }
  }

  private beginCrash(): void {
    this.status = "crashing";
    this.crashTimer = 0.48;
    this.sound.stopAmbient();
    this.sound.playHit();
    this.shake = this.settings.reducedShake ? 4 : 13;
    this.burstParticles(
      this.dino.state.x + 28,
      this.dino.state.y + 28,
      "#ff5a5f",
      this.settings.graphicsQuality === "high" ? 26 : 12
    );
    this.emitHud();
  }

  private handleGameOver(): void {
    this.status = "gameover";
    cancelAnimationFrame(this.rafId);
    this.sound.stopAmbient();
    if (this.bossDefeated) {
      this.burstParticles(this.dino.state.x + 28, this.dino.state.y + 28, "#44e5a0", 26);
    }

    const finalScore = Math.floor(this.score);
    if (finalScore > this.bestScore) {
      this.bestScore = finalScore;
      this.safeWrite(STORAGE_BEST_KEY, String(this.bestScore));
    }

    this.echo.finishRun(finalScore);
    this.adaptiveAI.recordRunEnd(
      this.elapsed,
      this.collisionsThisRun,
      this.combo.maxComboThisRun
    );

    this.burstParticles(
      this.dino.state.x + 28,
      this.dino.state.y + 28,
      this.bossDefeated ? "#44e5a0" : "#ff5a5f",
      26
    );
    this.renderOnce();
    this.emitHud();

    this.callbacks.onGameOver({
      score: finalScore,
      distance: Math.floor(this.distance),
      shardsCollected: this.shardsCollected,
      powerUpsCollected: this.powerUpsCollected,
      maxCombo: this.combo.maxComboThisRun,
      highestEvolution: this.evolution.currentStage,
      rewindsUsed: this.rewindsUsed,
      bossDefeated: this.bossDefeated,
      environmentsVisited: Array.from(this.visitedEnvs),
      durationSec: Math.round(this.elapsed * 10) / 10,
      mode: this.mode,
      environment: this.environment,
    });
  }

  private emitHud(): void {
    const stageMeta = this.evolution.getStageMeta();
    const nextStage = this.evolution.getNextStageMeta();
    const echoDelta =
      this.currentEchoSample !== null
        ? Math.floor(this.score) - this.currentEchoSample.score
        : null;

    this.callbacks.onHudUpdate({
      status: this.status,
      mode: this.mode,
      environment: this.environment,
      environmentName: ENVIRONMENTS[this.environment].name,
      score: Math.floor(this.score),
      bestScore: this.bestScore,
      distance: Math.floor(this.distance),
      speed: Math.round(this.speed * stageMeta.speedBonus),
      multiplier: this.combo.getMultiplier() * this.powerUps.getScoreMultiplier(),
      combo: this.combo.combo,
      comboTimerRatio: this.combo.getTimerRatio(),
      evolutionStage: stageMeta.stage,
      evolutionName: stageMeta.name,
      nextEvolutionScore: nextStage ? nextStage.scoreThreshold : null,
      rewindCharges: this.rewind.charges,
      maxRewindCharges: this.rewind.maxCharges,
      rewindEnergy: this.rewind.energy,
      activePowers: this.powerUps.snapshot(),
      activeEvent: this.events.activeEvent,
      eventWarning: this.events.warningText,
      timeRemaining: this.timeRemaining,
      echoDelta,
      bossHpRatio: this.boss.active ? this.boss.hp / this.boss.maxHp : null,
      bossDistance: this.boss.active && this.boss.escapePhase ? Math.ceil(this.boss.escapeTimer) : null,
      toastText: this.toastText,
    });
  }

  getLiveTelemetry() {
    return {
      x: Math.round(this.dino.state.x),
      y: Math.round(this.dino.state.y),
      ducking: this.dino.state.ducking,
      score: Math.floor(this.score),
      skinId: this.skinId,
      evolutionStage: this.evolution.currentStage,
      alive: this.status === "running" || this.status === "rewinding",
    };
  }

  renderOnce(): void {
    this.renderer.render({
      time: this.elapsed,
      scroll: this.scroll,
      envId: this.environment,
      nextEnvId: this.nextEnvId,
      envTransition: this.envTransition,
      shake: this.shake,
      dino: this.dino.state,
      dinoHitbox: this.dino.getHitbox(),
      skinId: this.skinId,
      shieldActive: this.powerUps.isActive("shield"),
      phaseActive: this.dino.state.dashTimer > 0 || this.powerUps.isActive("phase_shift"),
      crashed: this.status === "crashing" || (this.status === "gameover" && !this.bossDefeated),
      highQuality: this.settings.graphicsQuality === "high",
      echoSample: this.currentEchoSample,
      rivals: this.rivals,
      obstacles: this.obstacles,
      collectibles: this.collectibles,
      particles: this.particles,
      events: this.events,
      boss: this.boss,
      callouts: this.callouts,
      showHitboxes: this.settings.showHitboxes,
      highContrastTelegraphs: this.settings.highContrastTelegraphs,
      rewindVisualAlpha: this.rewind.visualAlpha,
      evolutionFlashAlpha:
        this.evolution.animationTimer > 0 ? this.evolution.animationTimer / 1.15 : 0,
      comboBreakAlpha:
        this.combo.breakFlashTimer > 0 ? this.combo.breakFlashTimer / 0.7 : 0,
    });
  }
}
