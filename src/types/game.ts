export type GameStatus =
  | "menu"
  | "running"
  | "paused"
  | "rewinding"
  | "evolving"
  | "crashing"
  | "gameover";

export type GameModeId =
  | "classic"
  | "time_attack"
  | "echo_challenge"
  | "evolution_challenge"
  | "boss_chase"
  | "daily_challenge";

export type EnvironmentId =
  | "ancient_lost_world"
  | "cyber_jungle"
  | "volcanic_wasteland"
  | "frozen_planet"
  | "abandoned_future_city";

export type PowerUpType =
  | "rewind_charge"
  | "shield"
  | "gravity_flip"
  | "magnet"
  | "slow_motion"
  | "double_score"
  | "phase_shift";

export type ObstacleBehavior =
  | "static"
  | "horizontal_patrol"
  | "lane_shifter"
  | "telegraph_trap"
  | "reactive_stalker"
  | "combo_gate";

export type EnvironmentalEventType =
  | "meteor_shower"
  | "electric_storm"
  | "gravity_distortion"
  | "sandstorm"
  | "low_visibility"
  | "time_dilation"
  | "collapsing_terrain";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DinoSkin {
  id: string;
  name: string;
  title: string;
  primary: string;
  secondary: string;
  belly: string;
  accent: string;
  eye: string;
  unlockLevel: number;
  legacyId?: string;
}

export interface TrailStyle {
  id: string;
  name: string;
  colorA: string;
  colorB: string;
  unlockLevel: number;
}

export interface EvolutionStage {
  stage: number;
  id: string;
  name: string;
  scoreThreshold: number;
  abilityName: string;
  abilityDesc: string;
  speedBonus: number;
  accentColor: string;
  scale: number;
}

export interface EnvironmentTheme {
  id: EnvironmentId;
  name: string;
  subtitle: string;
  skyTop: string;
  skyBottom: string;
  horizonGlow: string;
  celestialColor: string;
  farLayer: string;
  midLayer: string;
  groundTop: string;
  groundBottom: string;
  groundLine: string;
  accent: string;
  fogColor: string;
  collectibleName: string;
  ambientBaseHz: number;
}

export interface DinoState {
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
  grounded: boolean;
  ducking: boolean;
  gravityInverted: boolean;
  airJumpsLeft: number;
  maxAirJumps: number;
  dashCooldown: number;
  dashTimer: number;
  slamActive: boolean;
  invulnTimer: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stridePhase: number;
  squashX: number;
  squashY: number;
  evolutionStage: number;
}

export interface ObstacleEntity {
  active: boolean;
  id: number;
  kind: string;
  behavior: ObstacleBehavior;
  x: number;
  y: number;
  w: number;
  h: number;
  baseY: number;
  vx: number;
  vy: number;
  phase: number;
  warnTimer: number;
  warnDuration: number;
  armed: boolean;
  reacted: boolean;
  passed: boolean;
  nearMissAwarded: boolean;
  phaseable: boolean;
  color: string;
  accent: string;
  laneTargetY: number;
}

export interface CollectibleEntity {
  active: boolean;
  id: number;
  kind: "shard" | "powerup";
  powerType?: PowerUpType;
  x: number;
  y: number;
  r: number;
  phase: number;
  highRisk: boolean;
  value: number;
}

export interface ParticleEntity {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  glow: boolean;
  gravity: number;
}

export interface EchoFrame {
  t: number;
  x: number;
  y: number;
  ducking: boolean;
  gravityInverted: boolean;
  evolutionStage: number;
  score: number;
}

export interface RemoteRivalState {
  id: string;
  name: string;
  x: number;
  y: number;
  score: number;
  skinId: string;
  evolutionStage: number;
  ducking: boolean;
  alive: boolean;
  lastSeenMs: number;
}

export interface GameHUDState {
  status: GameStatus;
  mode: GameModeId;
  environment: EnvironmentId;
  environmentName: string;
  score: number;
  bestScore: number;
  distance: number;
  speed: number;
  multiplier: number;
  combo: number;
  comboTimerRatio: number;
  evolutionStage: number;
  evolutionName: string;
  nextEvolutionScore: number | null;
  rewindCharges: number;
  maxRewindCharges: number;
  rewindEnergy: number;
  activePowers: Record<PowerUpType, number>;
  activeEvent: EnvironmentalEventType | null;
  eventWarning: string | null;
  timeRemaining: number | null;
  echoDelta: number | null;
  bossHpRatio: number | null;
  bossDistance: number | null;
  toastText: string | null;
}

export interface SettingsState {
  soundEnabled: boolean;
  sfxVolume: number;
  ambientVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  graphicsQuality: "high" | "performance";
  reducedShake: boolean;
  showHitboxes: boolean;
  highContrastTelegraphs: boolean;
  keyJump: string;
  keyDuck: string;
  keyRewind: string;
  keySurge: string;
}
