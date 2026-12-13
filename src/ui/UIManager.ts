import {
  DINO_SKINS,
  ENVIRONMENTS,
  EVOLUTION_STAGES,
  TRAIL_STYLES,
} from "../game/constants.ts";
import { ENV_CYCLE_ORDER, type RunSummary } from "../game/GameWorld.ts";
import { ALL_POWER_UP_TYPES, POWER_UP_META } from "../game/PowerUpManager.ts";
import type {
  GlobalLeaderboardRow,
  MultiplayerClient,
  RoomSnapshot,
} from "../net/MultiplayerClient.ts";
import {
  ACHIEVEMENT_DEFS,
  type RunCompletionRewards,
  type SaveSystem,
} from "../progression/SaveSystem.ts";
import { drawDinoPreview } from "../render/DinoRenderer.ts";
import type {
  EnvironmentId,
  GameHUDState,
  GameModeId,
  SettingsState,
} from "../types/game.ts";

export interface UIActions {
  onStartRun: () => void;
  onResume: () => void;
  onPause: () => void;
  onReturnMenu: () => void;
  onRewind: () => void;
  onDash: () => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectEnvironment: (env: EnvironmentId, lockSingle: boolean) => void;
  onSelectSkin: (skinId: string) => void;
  onSelectTrail: (trailId: string) => void;
  onUpdateSettings: (next: SettingsState) => void;
}

const TUTORIAL_SEEN_KEY = "dre_tutorial_seen_v1";

const MODE_DEFINITIONS: Array<{
  id: GameModeId;
  name: string;
  tagline: string;
  rules: string;
}> = [
  {
    id: "classic",
    name: "Classic Survival",
    tagline: "Endless Horizon",
    rules: "Cycle smoothly across all 5 biomes with adaptive hazards and environmental events.",
  },
  {
    id: "daily_challenge",
    name: "Daily Challenge",
    tagline: "Seeded Biome +150 XP",
    rules: "Today's curated survival challenge with +12% velocity and a daily first-clear XP bonus.",
  },
  {
    id: "time_attack",
    name: "Time Attack",
    tagline: "90s High-Speed Blitz",
    rules: "Race a 90-second countdown. Collect shards to extend time and maximize score.",
  },
  {
    id: "echo_challenge",
    name: "Echo Challenge",
    tagline: "Race Your Best Ghost",
    rules: "Direct duel against your recorded Best Echo trajectory with live score delta.",
  },
  {
    id: "evolution_challenge",
    name: "Evolution Challenge",
    tagline: "Rapid Mutation",
    rules: "Evolution thresholds reduced by 45%. Reach Stage 5 Quantum Leviathan faster.",
  },
  {
    id: "boss_chase",
    name: "Boss Chase",
    tagline: "Chrono-Titan Encounter",
    rules: "Survive multi-pattern Titan attacks and outrun the Final Hyper-Gate Escape!",
  },
];

function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[ch] ?? ch;
  });
}

function formatKeyCode(code: string): string {
  if (code === "Space") return "SPACE";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Arrow")) return code.slice(5).toUpperCase();
  return code.toUpperCase();
}

export class UIManager {
  private readonly save: SaveSystem;
  private readonly mp: MultiplayerClient;
  private readonly actions: UIActions;
  private settings: SettingsState;
  private selectedMode: GameModeId = "classic";
  private selectedEnv: EnvironmentId = "ancient_lost_world";
  private lockSingleEnv = false;
  private lastHud: GameHUDState | null = null;
  private activeModal: string = "menu";
  private listeningKeyTarget: "keyJump" | "keyDuck" | "keyRewind" | "keySurge" | null = null;
  private mpLoading = false;

  private readonly elPilotLine = document.getElementById("brand-pilot-line")!;
  private readonly elScore = document.getElementById("hud-score")!;
  private readonly elBest = document.getElementById("hud-best")!;
  private readonly elEvo = document.getElementById("hud-evo")!;
  private readonly elCombo = document.getElementById("hud-combo")!;
  private readonly elComboBar = document.getElementById("hud-combo-bar")!;
  private readonly elCtxLabel = document.getElementById("hud-context-label")!;
  private readonly elCtxVal = document.getElementById("hud-context-val")!;
  private readonly elRewindCharges = document.getElementById("hud-rewind-charges")!;
  private readonly elDashState = document.getElementById("hud-dash-state")!;
  private readonly elDistancePill = document.getElementById("hud-distance-pill")!;
  private readonly elPowerStrip = document.getElementById("powerup-strip")!;
  private readonly elBossWrap = document.getElementById("boss-bar-wrap")!;
  private readonly elBossLabel = document.getElementById("boss-label")!;
  private readonly elBossFill = document.getElementById("boss-fill")!;
  private readonly elToast = document.getElementById("toast-banner")!;

  private readonly btnRewind = document.getElementById("btn-rewind") as HTMLButtonElement;
  private readonly btnDash = document.getElementById("btn-dash") as HTMLButtonElement;
  private readonly overlay = document.getElementById("stage-overlay")!;
  private readonly modal = document.getElementById("modal-container")!;
  private readonly pauseBtn = document.getElementById("btn-pause") as HTMLButtonElement;
  private readonly soundBtn = document.getElementById("btn-sound") as HTMLButtonElement;

  constructor(
    save: SaveSystem,
    mp: MultiplayerClient,
    initialSettings: SettingsState,
    actions: UIActions
  ) {
    this.save = save;
    this.mp = mp;
    this.settings = { ...initialSettings };
    this.actions = actions;

    this.bindHeaderControls();
    this.refreshPilotLine();

    if (this.shouldShowFirstTimeTutorial()) {
      this.showTutorial(true);
    } else {
      this.showMainMenu();
    }
  }

  private shouldShowFirstTimeTutorial(): boolean {
    try {
      const seen = localStorage.getItem(TUTORIAL_SEEN_KEY);
      return !seen && this.save.profile.stats.totalRuns === 0;
    } catch {
      return false;
    }
  }

  private markTutorialSeen(): void {
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, "1");
    } catch {
      // ignore
    }
  }

  isListeningForKeybind(): boolean {
    return this.listeningKeyTarget !== null;
  }

  private bindHeaderControls(): void {
    document.getElementById("btn-modes")?.addEventListener("click", () => this.showModeSelect());
    document.getElementById("btn-envs")?.addEventListener("click", () => this.showEnvSelect());
    document.getElementById("btn-garage")?.addEventListener("click", () => this.showGarage());
    document.getElementById("btn-evolution")?.addEventListener("click", () =>
      this.showEvolutionLab()
    );
    document.getElementById("btn-missions")?.addEventListener("click", () =>
      this.showAchievementsAndMissions("daily")
    );
    document.getElementById("btn-board")?.addEventListener("click", () =>
      this.showLeaderboard("local")
    );
    document.getElementById("btn-multi")?.addEventListener("click", () =>
      this.showMultiplayerLobby()
    );
    document.getElementById("btn-tutorial")?.addEventListener("click", () =>
      this.showTutorial(false)
    );
    document.getElementById("btn-settings")?.addEventListener("click", () =>
      this.showSettings("audio")
    );

    this.btnRewind.addEventListener("click", () => this.actions.onRewind());
    this.btnDash.addEventListener("click", () => this.actions.onDash());
    this.pauseBtn.addEventListener("click", () => {
      if (!this.lastHud) return;
      if (this.lastHud.status === "running") this.actions.onPause();
      else if (this.lastHud.status === "paused") this.actions.onResume();
    });
    this.soundBtn.addEventListener("click", () => {
      this.settings = { ...this.settings, soundEnabled: !this.settings.soundEnabled };
      this.syncSoundButton();
      this.actions.onUpdateSettings(this.settings);
    });
    this.syncSoundButton();
  }

  private syncSoundButton(): void {
    this.soundBtn.textContent = this.settings.soundEnabled ? "Audio: ON" : "Audio: OFF";
  }

  refreshPilotLine(): void {
    const lvl = this.save.getLevelProgress();
    this.elPilotLine.textContent = `${this.save.profile.playerName.toUpperCase()} · LV ${lvl.level} (${lvl.currentXp}/${lvl.neededXp} XP)`;
  }

  onMultiplayerRoomChanged(_room: RoomSnapshot | null): void {
    if (this.activeModal === "multiplayer") {
      this.showMultiplayerLobby();
    }
  }

  updateHud(hud: GameHUDState): void {
    this.lastHud = hud;
    this.elScore.textContent = String(hud.score).padStart(5, "0");
    this.elBest.textContent = String(hud.bestScore).padStart(5, "0");
    this.elEvo.textContent = `S${hud.evolutionStage} · ${hud.evolutionName}`;
    this.elCombo.textContent = `×${hud.multiplier.toFixed(1)}${hud.combo > 0 ? ` (${hud.combo})` : ""}`;
    this.elComboBar.style.width = `${Math.round(hud.comboTimerRatio * 100)}%`;

    if (hud.timeRemaining !== null) {
      this.elCtxLabel.textContent = "Time Attack";
      this.elCtxVal.textContent = `${hud.timeRemaining.toFixed(1)}s`;
      this.elCtxVal.style.color =
        hud.timeRemaining < 15 ? "var(--accent-crimson)" : "var(--accent-cyan)";
    } else if (hud.echoDelta !== null) {
      this.elCtxLabel.textContent = "Echo Delta";
      const sign = hud.echoDelta >= 0 ? "+" : "";
      this.elCtxVal.textContent = `${sign}${hud.echoDelta}`;
      this.elCtxVal.style.color =
        hud.echoDelta >= 0 ? "var(--accent-emerald)" : "var(--accent-amber)";
    } else {
      this.elCtxLabel.textContent = "Sector";
      this.elCtxVal.textContent = hud.environmentName;
      this.elCtxVal.style.color = "var(--text-main)";
    }

    this.elRewindCharges.textContent = `${hud.rewindCharges}/${hud.maxRewindCharges}`;
    this.btnRewind.classList.toggle("ready", hud.rewindCharges > 0 && hud.status === "running");

    if (hud.evolutionStage < 3) {
      this.elDashState.textContent = "STAGE 3";
      this.btnDash.classList.remove("ready");
    } else {
      this.elDashState.textContent = `READY [${formatKeyCode(this.settings.keySurge)}]`;
      this.btnDash.classList.add("ready");
    }

    this.elDistancePill.textContent = `${hud.distance}m · ${hud.speed} u/s · ${hud.environmentName}`;

    const activeChips = ALL_POWER_UP_TYPES.filter((t) => hud.activePowers[t] > 0)
      .map((t) => {
        const meta = POWER_UP_META[t];
        return `<span class="power-chip" style="border-color:${meta.color};color:${meta.color}">${meta.label} ${hud.activePowers[t].toFixed(1)}s</span>`;
      })
      .join("");
    this.elPowerStrip.innerHTML = activeChips;

    if (hud.bossHpRatio !== null) {
      this.elBossWrap.classList.remove("hidden");
      this.elBossFill.style.width = `${Math.round(hud.bossHpRatio * 100)}%`;
      this.elBossLabel.textContent =
        hud.bossDistance !== null
          ? `HYPER-GATE ESCAPE: ${hud.bossDistance}s`
          : `CHRONO-TITAN REX · ${Math.round(hud.bossHpRatio * 100)}%`;
    } else {
      this.elBossWrap.classList.add("hidden");
    }

    const bannerMsg = hud.toastText ?? hud.eventWarning;
    if (bannerMsg) {
      this.elToast.textContent = bannerMsg;
      this.elToast.classList.add("show");
    } else {
      this.elToast.classList.remove("show");
    }

    this.pauseBtn.disabled = hud.status !== "running" && hud.status !== "paused";
    this.pauseBtn.textContent = hud.status === "paused" ? "Resume" : "Pause";

    if (hud.status === "running" || hud.status === "rewinding" || hud.status === "crashing") {
      this.activeModal = "none";
      this.hideOverlay();
    } else if (hud.status === "paused" && this.activeModal === "none") {
      this.showPauseMenu();
    }
  }

  private showOverlay(modalId: string, html: string, wide = false): void {
    this.listeningKeyTarget = null;
    this.activeModal = modalId;
    this.modal.classList.toggle("wide", wide);
    this.modal.innerHTML = html;
    this.overlay.classList.remove("hidden");
  }

  private hideOverlay(): void {
    this.listeningKeyTarget = null;
    this.overlay.classList.add("hidden");
  }

  showMainMenu(): void {
    const p = this.save.profile;
    const activeSkin = DINO_SKINS.find((s) => s.id === p.selectedSkin) ?? DINO_SKINS[0];
    const activeMode =
      MODE_DEFINITIONS.find((m) => m.id === this.selectedMode) ?? MODE_DEFINITIONS[0];
    const activeEnv = ENVIRONMENTS[this.selectedEnv];
    const lvl = this.save.getLevelProgress();
    const dailyCleared = this.save.isDailyChallengeClearedToday();

    this.showOverlay(
      "menu",
      `
      <div class="modal-kicker">PILOT ${escapeHtml(p.playerName)} · LEVEL ${lvl.level}</div>
      <h2 class="modal-title">DINO RUSH — EVOLUTION</h2>
      <p class="modal-subtitle">
        Mode: <strong>${activeMode.name}</strong> · World: <strong>${this.lockSingleEnv ? activeEnv.name : "Auto-Rotate All 5"}</strong> · Chassis: <strong>${activeSkin.name}</strong>
      </p>
      <div class="stat-summary">
        <div class="stat-box"><div class="label">BEST SCORE</div><div class="val">${p.stats.bestScore}</div></div>
        <div class="stat-box"><div class="label">PEAK FORM</div><div class="val">STAGE ${p.stats.highestEvolution}</div></div>
        <div class="stat-box"><div class="label">DAILY CHALLENGE</div><div class="val" style="font-size:16px">${dailyCleared ? "✓ CLEARED" : "+150 XP READY"}</div></div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-start">LAUNCH RUN</button>
        <button class="btn" id="modal-daily">${dailyCleared ? "REPLAY DAILY" : "PLAY DAILY CHALLENGE"}</button>
        <button class="btn" id="modal-modes">GAME MODES</button>
        <button class="btn" id="modal-garage">GARAGE</button>
        <button class="btn" id="modal-tutorial">HOW TO PLAY</button>
      </div>
    `,
      true
    );

    document.getElementById("modal-start")?.addEventListener("click", () => this.actions.onStartRun());
    document.getElementById("modal-daily")?.addEventListener("click", () => {
      this.selectedMode = "daily_challenge";
      this.actions.onSelectMode("daily_challenge");
      this.actions.onStartRun();
    });
    document.getElementById("modal-modes")?.addEventListener("click", () => this.showModeSelect());
    document.getElementById("modal-garage")?.addEventListener("click", () => this.showGarage());
    document.getElementById("modal-tutorial")?.addEventListener("click", () =>
      this.showTutorial(false)
    );
  }

  showTutorial(firstTime: boolean): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const kJump = formatKeyCode(this.settings.keyJump);
    const kDuck = formatKeyCode(this.settings.keyDuck);
    const kRewind = formatKeyCode(this.settings.keyRewind);
    const kSurge = formatKeyCode(this.settings.keySurge);

    this.showOverlay(
      "tutorial",
      `
      <div class="modal-kicker">${firstTime ? "WELCOME, PILOT · FIRST-RUN BRIEFING" : "TRAINING MANUAL"}</div>
      <h2 class="modal-title">HOW TO PLAY</h2>
      <p class="modal-subtitle">Master movement, combos, evolution milestones, and temporal powers to survive.</p>
      <div class="tutorial-grid">
        <div class="tutorial-step">
          <strong>1. Jump &amp; Air Control (${kJump} / ↑)</strong>
          <p>Tap ${kJump} to hop, hold slightly longer for full arc. At Evolution Stage 2+, press again mid-air to Double Jump!</p>
        </div>
        <div class="tutorial-step">
          <strong>2. Slide &amp; Seismic Slam (${kDuck})</strong>
          <p>Hold ${kDuck} on ground to slide under high drones, or mid-air to fast-fall. At Stage 4+, fast-fall triggers Seismic Slam!</p>
        </div>
        <div class="tutorial-step">
          <strong>3. Time Rewind (${kRewind})</strong>
          <p>Press ${kRewind} (or collide while holding a charge) to rewind 2.4s back. Anti-farm guards block duplicate shard scoring.</p>
        </div>
        <div class="tutorial-step">
          <strong>4. Combos, Near-Miss &amp; Surge (${kSurge})</strong>
          <p>Skim close to hazards for Near-Miss bonuses up to ×5.0 combo. Reach 1,200 pts to unlock ${kSurge} Phase Surge air-dash.</p>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="tut-start">GOT IT — LAUNCH RUN</button>
        <button class="btn" id="tut-menu">MAIN MENU</button>
      </div>
    `,
      true
    );

    document.getElementById("tut-start")?.addEventListener("click", () => {
      this.markTutorialSeen();
      this.actions.onStartRun();
    });
    document.getElementById("tut-menu")?.addEventListener("click", () => {
      this.markTutorialSeen();
      this.backFromModal();
    });
  }

  showModeSelect(): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const cards = MODE_DEFINITIONS.map(
      (m) => `
      <button class="info-card ${m.id === this.selectedMode ? "active" : ""}" data-mode="${m.id}">
        <h4>${m.name} <small style="color:var(--accent-cyan)">· ${m.tagline}</small></h4>
        <p>${m.rules}</p>
      </button>
    `
    ).join("");

    this.showOverlay(
      "modes",
      `
      <div class="modal-kicker">6 OPERATION MODES</div>
      <h2 class="modal-title">SELECT OPERATION MODE</h2>
      <div class="card-grid-2">${cards}</div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-mode-launch">LAUNCH SELECTED MODE</button>
        <button class="btn" id="modal-mode-back">BACK</button>
      </div>
    `,
      true
    );

    this.modal.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode as GameModeId;
        if (!mode) return;
        this.selectedMode = mode;
        this.actions.onSelectMode(mode);
        this.showModeSelect();
      });
    });

    document.getElementById("modal-mode-launch")?.addEventListener("click", () =>
      this.actions.onStartRun()
    );
    document.getElementById("modal-mode-back")?.addEventListener("click", () => this.backFromModal());
  }

  showEnvSelect(): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const cards = ENV_CYCLE_ORDER.map((id) => {
      const env = ENVIRONMENTS[id];
      const active = this.selectedEnv === id;
      return `
        <button class="info-card ${active ? "active" : ""}" data-env="${id}">
          <div class="skin-swatch" style="background: linear-gradient(90deg, ${env.skyBottom}, ${env.groundLine}, ${env.accent});"></div>
          <h4>${env.name}</h4>
          <p>${env.subtitle}<br><small>Relic: ${env.collectibleName}</small></p>
        </button>
      `;
    }).join("");

    this.showOverlay(
      "envs",
      `
      <div class="modal-kicker">5 PARALLAX BIOMES WITH DAY/NIGHT &amp; WEATHER</div>
      <h2 class="modal-title">ENVIRONMENT SELECTOR</h2>
      <div class="card-grid-2">${cards}</div>
      <label class="setting-row" style="max-width:420px;margin:10px auto;">
        <span>Auto-Rotate Across All 5 Worlds</span>
        <input type="checkbox" id="env-rotate-toggle" ${!this.lockSingleEnv ? "checked" : ""}>
      </label>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-env-done">APPLY &amp; BACK</button>
      </div>
    `,
      true
    );

    this.modal.querySelectorAll<HTMLButtonElement>("[data-env]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.env as EnvironmentId;
        if (!id) return;
        this.selectedEnv = id;
        this.actions.onSelectEnvironment(id, this.lockSingleEnv);
        this.showEnvSelect();
      });
    });

    document.getElementById("env-rotate-toggle")?.addEventListener("change", (e) => {
      this.lockSingleEnv = !(e.target as HTMLInputElement).checked;
      this.actions.onSelectEnvironment(this.selectedEnv, this.lockSingleEnv);
    });

    document.getElementById("modal-env-done")?.addEventListener("click", () => this.backFromModal());
  }

  showGarage(): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const lvl = this.save.profile.level;

    const skinCards = DINO_SKINS.map((skin) => {
      const unlocked = lvl >= skin.unlockLevel;
      const active = skin.id === this.save.profile.selectedSkin;
      return `
        <button class="skin-card ${active ? "active" : ""}" data-skin="${skin.id}" ${unlocked ? "" : "disabled"}>
          <div class="skin-swatch" style="background: linear-gradient(90deg, ${skin.primary}, ${skin.accent});"></div>
          <div class="skin-name">${unlocked ? "" : "🔒 "}${skin.name}</div>
          <div class="skin-meta">${unlocked ? skin.title : `Unlocks at Level ${skin.unlockLevel}`}</div>
        </button>
      `;
    }).join("");

    const trailCards = TRAIL_STYLES.map((trail) => {
      const unlocked = lvl >= trail.unlockLevel;
      const active = trail.id === this.save.profile.selectedTrail;
      return `
        <button class="skin-card ${active ? "active" : ""}" data-trail="${trail.id}" ${unlocked ? "" : "disabled"}>
          <div class="skin-swatch" style="background: linear-gradient(90deg, ${trail.colorA}, ${trail.colorB});"></div>
          <div class="skin-name">${unlocked ? "" : "🔒 "}${trail.name}</div>
          <div class="skin-meta">${unlocked ? "Energy Slipstream" : `Unlocks at Level ${trail.unlockLevel}`}</div>
        </button>
      `;
    }).join("");

    this.showOverlay(
      "garage",
      `
      <div class="modal-kicker">CHARACTER GARAGE · PILOT LEVEL ${lvl}</div>
      <h2 class="modal-title">CHASSIS &amp; TRAILS</h2>
      <div class="garage-preview-wrap">
        <canvas class="garage-preview-canvas" id="garage-preview" width="320" height="118"></canvas>
      </div>
      <div class="skin-grid">${skinCards}</div>
      <div class="modal-kicker" style="margin-top:12px">MOTION TRAILS</div>
      <div class="skin-grid">${trailCards}</div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-garage-back">DONE</button>
      </div>
    `,
      true
    );

    const previewCanvas = document.getElementById("garage-preview") as HTMLCanvasElement | null;
    if (previewCanvas) {
      drawDinoPreview(
        previewCanvas,
        this.save.profile.selectedSkin,
        this.save.profile.selectedTrail,
        Math.max(2, this.save.profile.stats.highestEvolution)
      );
    }

    this.modal.querySelectorAll<HTMLButtonElement>("[data-skin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.skin;
        if (!id) return;
        if (this.save.selectSkin(id)) {
          this.actions.onSelectSkin(id);
          this.showGarage();
        }
      });
    });

    this.modal.querySelectorAll<HTMLButtonElement>("[data-trail]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.trail;
        if (!id) return;
        if (this.save.selectTrail(id)) {
          this.actions.onSelectTrail(id);
          this.showGarage();
        }
      });
    });

    document.getElementById("modal-garage-back")?.addEventListener("click", () =>
      this.backFromModal()
    );
  }

  showEvolutionLab(): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const peak = this.save.profile.stats.highestEvolution;
    const cards = EVOLUTION_STAGES.map((st) => {
      const unlocked = peak >= st.stage;
      return `
        <div class="evo-card ${unlocked ? "unlocked" : ""}">
          <div class="evo-stage" style="color: ${st.accentColor}">Stage ${st.stage} · ${st.scoreThreshold} PTS</div>
          <div class="evo-name">${unlocked ? "✓ " : "🔒 "}${st.name}</div>
          <div class="evo-desc"><strong>${st.abilityName}:</strong> ${st.abilityDesc}</div>
        </div>
      `;
    }).join("");

    this.showOverlay(
      "evolution",
      `
      <div class="modal-kicker">ADAPTIVE EVOLUTION MATRIX</div>
      <h2 class="modal-title">EVOLUTION LAB</h2>
      <p class="modal-subtitle">Highest Form Reached: <strong>Stage ${peak}</strong></p>
      <div class="evo-grid">${cards}</div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-evo-back">BACK</button>
      </div>
    `,
      true
    );

    document.getElementById("modal-evo-back")?.addEventListener("click", () => this.backFromModal());
  }

  showAchievementsAndMissions(
    tab: "daily" | "weekly" | "achievements" | "stats" | "history"
  ): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const p = this.save.profile;
    const lvl = this.save.getLevelProgress();

    let body = "";
    if (tab === "daily" || tab === "weekly") {
      const list = tab === "daily" ? p.dailyMissions : p.weeklyChallenges;
      body = `<div class="card-grid-2">${list
        .map(
          (m) => `
          <div class="info-card ${m.claimed ? "done" : ""}">
            <h4>${m.claimed ? "✓ " : ""}${m.title} <small style="color:var(--accent-amber)">+${m.xpReward} XP</small></h4>
            <p>${m.desc}<br><strong>${Math.min(m.progress, m.goal)} / ${m.goal}</strong></p>
          </div>
        `
        )
        .join("")}</div>`;
    } else if (tab === "achievements") {
      body = `<div class="card-grid-2">${ACHIEVEMENT_DEFS.map((a) => {
        const unlockedDate = p.unlockedAchievements[a.id];
        return `
          <div class="info-card ${unlockedDate ? "done" : ""}">
            <h4>${unlockedDate ? "✓ " : "🔒 "}${a.title} <small style="color:var(--accent-cyan)">+${a.xpReward} XP</small></h4>
            <p>${a.desc}${unlockedDate ? `<br>Unlocked ${unlockedDate}` : ""}</p>
          </div>
        `;
      }).join("")}</div>`;
    } else if (tab === "stats") {
      const s = p.stats;
      body = `
        <div class="stat-summary">
          <div class="stat-box"><div class="label">TOTAL RUNS</div><div class="val">${s.totalRuns}</div></div>
          <div class="stat-box"><div class="label">TOTAL DISTANCE</div><div class="val">${s.totalDistance}m</div></div>
          <div class="stat-box"><div class="label">BEST COMBO</div><div class="val">${s.bestCombo}×</div></div>
          <div class="stat-box"><div class="label">RELICS COLLECTED</div><div class="val">${s.totalShards}</div></div>
          <div class="stat-box"><div class="label">REWINDS USED</div><div class="val">${s.totalRewinds}</div></div>
          <div class="stat-box"><div class="label">TITAN ESCAPES</div><div class="val">${s.bossDefeats}</div></div>
        </div>
      `;
    } else {
      const rows = p.runHistory.length
        ? p.runHistory
            .slice(0, 10)
            .map(
              (r) =>
                `<tr><td>${r.date}</td><td>${r.mode}</td><td>${r.score}</td><td>${r.distance}m</td><td>S${r.highestEvolution}</td></tr>`
            )
            .join("")
        : `<tr><td colspan="5">No completed runs recorded yet. Play a run to build your history!</td></tr>`;
      body = `
        <table class="data-table">
          <thead><tr><th>DATE</th><th>MODE</th><th>SCORE</th><th>DIST</th><th>FORM</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    }

    this.showOverlay(
      "missions",
      `
      <div class="modal-kicker">PILOT LEVEL ${lvl.level} · ${lvl.currentXp}/${lvl.neededXp} XP</div>
      <h2 class="modal-title">MISSIONS, BADGES &amp; TELEMETRY</h2>
      <div class="tab-row">
        <button class="tab-btn ${tab === "daily" ? "active" : ""}" data-tab="daily">Daily Missions</button>
        <button class="tab-btn ${tab === "weekly" ? "active" : ""}" data-tab="weekly">Weekly Challenges</button>
        <button class="tab-btn ${tab === "achievements" ? "active" : ""}" data-tab="achievements">Achievements</button>
        <button class="tab-btn ${tab === "stats" ? "active" : ""}" data-tab="stats">Personal Stats</button>
        <button class="tab-btn ${tab === "history" ? "active" : ""}" data-tab="history">Run History</button>
      </div>
      ${body}
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-missions-back">CLOSE</button>
      </div>
    `,
      true
    );

    this.modal.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.tab as "daily" | "weekly" | "achievements" | "stats" | "history";
        this.showAchievementsAndMissions(next);
      });
    });

    document.getElementById("modal-missions-back")?.addEventListener("click", () =>
      this.backFromModal()
    );
  }

  async showLeaderboard(tab: "local" | "global"): Promise<void> {
    if (this.lastHud?.status === "running") this.actions.onPause();

    if (tab === "local") {
      const board = this.save.profile.localLeaderboard;
      const rows = board.length
        ? board
            .map(
              (r, i) =>
                `<tr><td>#${i + 1}</td><td>${escapeHtml(r.name)}</td><td>${r.mode}</td><td>${r.score}</td><td>${r.date}</td></tr>`
            )
            .join("")
        : `<tr><td colspan="5">No local scores recorded on this device yet.</td></tr>`;

      this.showOverlay(
        "board",
        `
        <div class="modal-kicker">DEVICE RANKINGS</div>
        <h2 class="modal-title">LEADERBOARD</h2>
        <div class="tab-row">
          <button class="tab-btn active" data-ltab="local">Local Device Top 10</button>
          <button class="tab-btn" data-ltab="global">Global Server Leaderboard</button>
        </div>
        <div class="feedback-banner">Local scores are saved only in this browser and are never presented as global rankings.</div>
        <table class="data-table">
          <thead><tr><th>RANK</th><th>PILOT</th><th>MODE</th><th>SCORE</th><th>DATE</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="modal-actions">
          <button class="btn btn-primary" id="modal-board-back">BACK</button>
        </div>
      `,
        true
      );
    } else {
      this.showOverlay(
        "board",
        `
        <div class="modal-kicker">SERVER-VALIDATED RANKINGS</div>
        <h2 class="modal-title">GLOBAL LEADERBOARD</h2>
        <div class="tab-row">
          <button class="tab-btn" data-ltab="local">Local Device Top 10</button>
          <button class="tab-btn active" data-ltab="global">Global Server Leaderboard</button>
        </div>
        <div id="global-board-body"><div class="feedback-banner">Loading rankings from server...</div></div>
        <div class="modal-actions">
          <button class="btn" id="modal-board-refresh">REFRESH</button>
          <button class="btn btn-primary" id="modal-board-back">BACK</button>
        </div>
      `,
        true
      );

      document.getElementById("modal-board-refresh")?.addEventListener("click", () => {
        void this.showLeaderboard("global");
      });

      const res = await this.mp.fetchGlobalLeaderboard();
      const target = document.getElementById("global-board-body");
      if (target && this.activeModal === "board") {
        if (!res.online) {
          target.innerHTML = `<div class="feedback-banner error">SERVER OFFLINE — ${escapeHtml(res.error ?? "Backend not reachable.")}</div>`;
        } else {
          const rows = res.rows.length
            ? res.rows
                .map(
                  (r: GlobalLeaderboardRow, i: number) =>
                    `<tr><td>#${i + 1}</td><td>${escapeHtml(r.player_name)}</td><td>${r.mode}</td><td>${r.score}</td><td>S${r.evolution_stage}</td></tr>`
                )
                .join("")
            : `<tr><td colspan="5">Server connected, but no validated runs have been submitted yet.</td></tr>`;
          target.innerHTML = `
            <div class="feedback-banner success">SQLITE SERVER CONNECTED · Showing server-validated runs</div>
            <table class="data-table">
              <thead><tr><th>RANK</th><th>PILOT</th><th>MODE</th><th>SCORE</th><th>FORM</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          `;
        }
      }
    }

    this.modal.querySelectorAll<HTMLButtonElement>("[data-ltab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.ltab as "local" | "global";
        void this.showLeaderboard(next);
      });
    });

    document.getElementById("modal-board-back")?.addEventListener("click", () =>
      this.backFromModal()
    );
  }

  showMultiplayerLobby(): void {
    if (this.lastHud?.status === "running") this.actions.onPause();
    const room = this.mp.room;
    const playerName = this.save.profile.playerName;

    let body = "";
    if (this.mpLoading) {
      body = `<div class="feedback-banner">Connecting to multiplayer server...</div>`;
    } else if (!this.mp.connected) {
      const isErr = this.mp.statusMessage.toLowerCase().includes("unreachable") ||
        this.mp.statusMessage.toLowerCase().includes("timed out") ||
        this.mp.statusMessage.toLowerCase().includes("invalid");
      body = `
        <div class="feedback-banner ${isErr ? "error" : ""}">${escapeHtml(this.mp.statusMessage)}</div>
        <p class="modal-subtitle">
          Connect to the Node.js WebSocket server to create private rooms, share 6-character join codes, and race live rival ghosts.
        </p>
        <div class="inline-form">
          <input class="input-field" id="mp-url" placeholder="Auto (same origin /ws)" style="width:240px">
          <button class="btn btn-primary" id="mp-connect">CONNECT TO SERVER</button>
        </div>
      `;
    } else if (!room) {
      body = `
        <div class="feedback-banner success">SERVER CONNECTED · ID ${escapeHtml(this.mp.selfId ?? "?")}</div>
        <div class="card-grid-2">
          <div class="info-card">
            <h4>Create Private Room</h4>
            <p>Generate a 6-character invite code for friend races in ${this.selectedMode}.</p>
            <div style="margin-top:10px">
              <button class="btn btn-primary" id="mp-create-room">CREATE ROOM</button>
            </div>
          </div>
          <div class="info-card">
            <h4>Join With Code</h4>
            <p>Enter a friend's 6-character room code to enter their lobby.</p>
            <div class="inline-form" style="justify-content:flex-start;margin-top:8px">
              <input class="input-field" id="mp-join-code" maxlength="6" placeholder="ROOM CODE" style="width:120px;text-transform:uppercase">
              <button class="btn" id="mp-join-btn">JOIN</button>
            </div>
          </div>
        </div>
        <div style="margin-top:8px">
          <button class="btn btn-danger" id="mp-disconnect">DISCONNECT</button>
        </div>
      `;
    } else {
      const isHost = room.hostId === this.mp.selfId;
      const selfPlayer = room.players.find((p) => p.id === this.mp.selfId);
      const playersHtml = room.players
        .map(
          (pl) =>
            `<tr><td>${escapeHtml(pl.name)}${pl.id === room.hostId ? " (HOST)" : ""}</td><td>${pl.skinId}</td><td>${pl.ready ? "✓ READY" : "WAITING"}</td><td>${pl.score}</td></tr>`
        )
        .join("");

      const resultsHtml =
        room.results.length > 0
          ? `<div class="modal-kicker" style="margin-top:12px">RACE RESULTS</div>
             <table class="data-table"><thead><tr><th>PLACE</th><th>PILOT</th><th>SCORE</th><th>DIST</th></tr></thead>
             <tbody>${room.results
               .map(
                 (r) =>
                   `<tr><td>#${r.place}</td><td>${escapeHtml(r.name)}</td><td>${r.score}</td><td>${r.distance}m</td></tr>`
               )
               .join("")}</tbody></table>`
          : "";

      body = `
        <div class="feedback-banner success">ROOM CODE: ${escapeHtml(room.code)} · ${room.status.toUpperCase()}</div>
        <p class="modal-subtitle">Share code <strong>${escapeHtml(room.code)}</strong> with friends. Mode: <strong>${room.mode}</strong> · World: <strong>${ENVIRONMENTS[room.environment].name}</strong></p>
        <table class="data-table">
          <thead><tr><th>PILOT</th><th>CHASSIS</th><th>STATUS</th><th>SCORE</th></tr></thead>
          <tbody>${playersHtml}</tbody>
        </table>
        ${resultsHtml}
        <div class="modal-actions">
          <button class="btn" id="mp-ready-btn">${selfPlayer?.ready ? "UNREADY" : "MARK READY"}</button>
          ${isHost ? `<button class="btn btn-primary" id="mp-start-race">START FRIEND RACE</button>` : ""}
          <button class="btn btn-danger" id="mp-leave-room">LEAVE ROOM</button>
        </div>
      `;
    }

    this.showOverlay(
      "multiplayer",
      `
      <div class="modal-kicker">LIVE WEBSOCKET MULTIPLAYER</div>
      <h2 class="modal-title">MULTIPLAYER LOBBY</h2>
      ${body}
      <div class="modal-actions">
        <button class="btn" id="modal-mp-back">BACK</button>
      </div>
    `,
      true
    );

    document.getElementById("mp-connect")?.addEventListener("click", async () => {
      const custom = (document.getElementById("mp-url") as HTMLInputElement | null)?.value;
      this.mpLoading = true;
      this.showMultiplayerLobby();
      await this.mp.connect(custom);
      this.mpLoading = false;
      this.showMultiplayerLobby();
    });
    document.getElementById("mp-disconnect")?.addEventListener("click", () => {
      this.mp.disconnect();
      this.showMultiplayerLobby();
    });
    document.getElementById("mp-create-room")?.addEventListener("click", () => {
      this.mp.createRoom(
        playerName,
        this.save.profile.selectedSkin,
        this.selectedMode,
        this.selectedEnv
      );
    });
    document.getElementById("mp-join-btn")?.addEventListener("click", () => {
      const code = (document.getElementById("mp-join-code") as HTMLInputElement).value;
      if (code.trim()) {
        this.mp.joinRoom(code, playerName, this.save.profile.selectedSkin);
      }
    });
    document.getElementById("mp-ready-btn")?.addEventListener("click", () => {
      const selfP = this.mp.room?.players.find((pl) => pl.id === this.mp.selfId);
      this.mp.toggleReady(!(selfP?.ready ?? false));
    });
    document.getElementById("mp-start-race")?.addEventListener("click", () => {
      this.mp.startRace();
    });
    document.getElementById("mp-leave-room")?.addEventListener("click", () => {
      this.mp.leaveRoom();
      this.showMultiplayerLobby();
    });
    document.getElementById("modal-mp-back")?.addEventListener("click", () => this.backFromModal());
  }

  showPauseMenu(): void {
    this.showOverlay(
      "pause",
      `
      <div class="modal-kicker">SIMULATION SUSPENDED</div>
      <h2 class="modal-title">RUN PAUSED</h2>
      <p class="modal-subtitle">Press P or Resume to continue your sprint.</p>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-resume">RESUME</button>
        <button class="btn" id="modal-restart">RESTART</button>
        <button class="btn btn-danger" id="modal-menu">MAIN MENU</button>
      </div>
    `
    );

    document.getElementById("modal-resume")?.addEventListener("click", () => this.actions.onResume());
    document.getElementById("modal-restart")?.addEventListener("click", () =>
      this.actions.onStartRun()
    );
    document.getElementById("modal-menu")?.addEventListener("click", () => {
      this.actions.onReturnMenu();
      this.showMainMenu();
    });
  }

  showGameOver(
    summary: RunSummary,
    rewards: RunCompletionRewards,
    serverSyncNote: string
  ): void {
    this.refreshPilotLine();
    const rewardBits: string[] = [`+${rewards.xpEarned} XP`];
    if (rewards.leveledUpTo) rewardBits.push(`LEVEL UP → LV ${rewards.leveledUpTo}!`);
    if (rewards.newAchievements.length > 0) {
      rewardBits.push(
        `Unlocked: ${rewards.newAchievements.map((a) => a.title).join(", ")}`
      );
    }
    if (rewards.completedMissions.length > 0) {
      rewardBits.push(
        `Missions: ${rewards.completedMissions.map((m) => m.title).join(", ")}`
      );
    }
    if (rewards.newlyUnlockedSkins.length > 0 || rewards.newlyUnlockedTrails.length > 0) {
      rewardBits.push(
        `New Garage Gear: ${[...rewards.newlyUnlockedSkins, ...rewards.newlyUnlockedTrails].join(", ")}`
      );
    }

    this.showOverlay(
      "gameover",
      `
      <div class="modal-kicker">${summary.bossDefeated ? "TITAN ESCAPE VICTORY!" : "TELEMETRY REPORT"}</div>
      <h2 class="modal-title">${summary.bossDefeated ? "HYPER-GATE CLEARED" : "RUN TERMINATED"}</h2>
      <div class="stat-summary">
        <div class="stat-box"><div class="label">SCORE</div><div class="val">${summary.score}</div></div>
        <div class="stat-box"><div class="label">MAX COMBO</div><div class="val">${summary.maxCombo}×</div></div>
        <div class="stat-box"><div class="label">PEAK FORM</div><div class="val">STAGE ${summary.highestEvolution}</div></div>
      </div>
      <div class="xp-pill">${escapeHtml(rewardBits.join(" · "))}</div>
      <p class="modal-subtitle" style="margin-bottom:10px">
        ${summary.distance}m · ${summary.shardsCollected} Relics · ${summary.powerUpsCollected} Power-Ups · ${escapeHtml(serverSyncNote)}
      </p>
      <div class="inline-form">
        <input class="input-field" id="go-callsign" maxlength="16" value="${escapeHtml(this.save.profile.playerName)}" aria-label="Pilot callsign">
        <button class="btn" id="go-save-name">SAVE CALLSIGN</button>
      </div>
      <div id="go-save-msg" style="font-size:11px;color:var(--accent-emerald);min-height:16px"></div>
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-retry">RUN AGAIN (R)</button>
        <button class="btn" id="modal-menu">MAIN MENU</button>
      </div>
    `,
      true
    );

    document.getElementById("go-save-name")?.addEventListener("click", () => {
      const val = (document.getElementById("go-callsign") as HTMLInputElement).value;
      const msgEl = document.getElementById("go-save-msg");
      if (!val.trim()) {
        if (msgEl) {
          msgEl.style.color = "#ff99a5";
          msgEl.textContent = "Callsign cannot be empty.";
        }
        return;
      }
      this.save.setPlayerName(val);
      this.refreshPilotLine();
      if (msgEl) {
        msgEl.style.color = "var(--accent-emerald)";
        msgEl.textContent = `Callsign updated to ${this.save.profile.playerName}.`;
      }
    });
    document.getElementById("modal-retry")?.addEventListener("click", () =>
      this.actions.onStartRun()
    );
    document.getElementById("modal-menu")?.addEventListener("click", () => {
      this.actions.onReturnMenu();
      this.showMainMenu();
    });
  }

  showSettings(tab: "audio" | "graphics" | "controls" = "audio"): void {
    if (this.lastHud?.status === "running") this.actions.onPause();

    let body = "";
    if (tab === "audio") {
      body = `
        <div class="settings-list">
          <label class="setting-row">
            <span>Master Audio</span>
            <input type="checkbox" id="set-sound" ${this.settings.soundEnabled ? "checked" : ""}>
          </label>
          <label class="setting-row">
            <span>Background Music</span>
            <input type="checkbox" id="set-music-on" ${this.settings.musicEnabled ? "checked" : ""}>
          </label>
          <label class="setting-row">
            <span>Music Volume (${Math.round(this.settings.musicVolume * 100)}%)</span>
            <input type="range" id="set-music-vol" min="0" max="1" step="0.05" value="${this.settings.musicVolume}">
          </label>
          <label class="setting-row">
            <span>SFX Volume (${Math.round(this.settings.sfxVolume * 100)}%)</span>
            <input type="range" id="set-sfx" min="0" max="1" step="0.05" value="${this.settings.sfxVolume}">
          </label>
          <label class="setting-row">
            <span>Biome Ambience Volume (${Math.round(this.settings.ambientVolume * 100)}%)</span>
            <input type="range" id="set-ambient" min="0" max="1" step="0.05" value="${this.settings.ambientVolume}">
          </label>
        </div>
      `;
    } else if (tab === "graphics") {
      body = `
        <div class="settings-list">
          <label class="setting-row">
            <span>Graphics Quality (Weather &amp; Glow)</span>
            <select class="input-field" id="set-gfx">
              <option value="high" ${this.settings.graphicsQuality === "high" ? "selected" : ""}>High (Full Weather &amp; Glow)</option>
              <option value="performance" ${this.settings.graphicsQuality === "performance" ? "selected" : ""}>Performance (Low Particles)</option>
            </select>
          </label>
          <label class="setting-row">
            <span>High-Contrast Hazard Telegraphs</span>
            <input type="checkbox" id="set-telegraphs" ${this.settings.highContrastTelegraphs ? "checked" : ""}>
          </label>
          <label class="setting-row">
            <span>Reduced Camera Shake</span>
            <input type="checkbox" id="set-shake" ${this.settings.reducedShake ? "checked" : ""}>
          </label>
          <label class="setting-row">
            <span>Debug Hitbox Overlay</span>
            <input type="checkbox" id="set-hitboxes" ${this.settings.showHitboxes ? "checked" : ""}>
          </label>
        </div>
      `;
    } else {
      body = `
        <div class="settings-list">
          <label class="setting-row">
            <span>Pilot Callsign</span>
            <input class="input-field" id="set-name" maxlength="16" value="${escapeHtml(this.save.profile.playerName)}">
          </label>
          <div class="setting-row">
            <span>Jump / Double-Jump</span>
            <button class="keybind-btn" data-bind="keyJump">${formatKeyCode(this.settings.keyJump)}</button>
          </div>
          <div class="setting-row">
            <span>Duck / Slide / Seismic Slam</span>
            <button class="keybind-btn" data-bind="keyDuck">${formatKeyCode(this.settings.keyDuck)}</button>
          </div>
          <div class="setting-row">
            <span>Time Rewind</span>
            <button class="keybind-btn" data-bind="keyRewind">${formatKeyCode(this.settings.keyRewind)}</button>
          </div>
          <div class="setting-row">
            <span>Phase Surge Dash</span>
            <button class="keybind-btn" data-bind="keySurge">${formatKeyCode(this.settings.keySurge)}</button>
          </div>
        </div>
        <div style="margin-top:6px">
          <button class="btn" id="set-reset-keys">RESET DEFAULT KEYS</button>
        </div>
      `;
    }

    this.showOverlay(
      "settings",
      `
      <div class="modal-kicker">SYSTEM CONFIGURATION</div>
      <h2 class="modal-title">SETTINGS</h2>
      <div class="tab-row">
        <button class="tab-btn ${tab === "audio" ? "active" : ""}" data-stab="audio">Audio &amp; Music</button>
        <button class="tab-btn ${tab === "graphics" ? "active" : ""}" data-stab="graphics">Graphics</button>
        <button class="tab-btn ${tab === "controls" ? "active" : ""}" data-stab="controls">Controls &amp; Profile</button>
      </div>
      ${body}
      <div class="modal-actions">
        <button class="btn btn-primary" id="modal-settings-done">SAVE &amp; CLOSE</button>
      </div>
    `,
      true
    );

    this.modal.querySelectorAll<HTMLButtonElement>("[data-stab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextTab = btn.dataset.stab as "audio" | "graphics" | "controls";
        this.showSettings(nextTab);
      });
    });

    const applyAudio = () => {
      const soundEl = document.getElementById("set-sound") as HTMLInputElement | null;
      const musicOnEl = document.getElementById("set-music-on") as HTMLInputElement | null;
      const musicVolEl = document.getElementById("set-music-vol") as HTMLInputElement | null;
      const sfxEl = document.getElementById("set-sfx") as HTMLInputElement | null;
      const ambEl = document.getElementById("set-ambient") as HTMLInputElement | null;

      this.settings = {
        ...this.settings,
        soundEnabled: soundEl ? soundEl.checked : this.settings.soundEnabled,
        musicEnabled: musicOnEl ? musicOnEl.checked : this.settings.musicEnabled,
        musicVolume: musicVolEl ? Number(musicVolEl.value) : this.settings.musicVolume,
        sfxVolume: sfxEl ? Number(sfxEl.value) : this.settings.sfxVolume,
        ambientVolume: ambEl ? Number(ambEl.value) : this.settings.ambientVolume,
      };
      this.syncSoundButton();
      this.actions.onUpdateSettings(this.settings);
    };

    const applyGraphics = () => {
      const gfxEl = document.getElementById("set-gfx") as HTMLSelectElement | null;
      const teleEl = document.getElementById("set-telegraphs") as HTMLInputElement | null;
      const shakeEl = document.getElementById("set-shake") as HTMLInputElement | null;
      const hitEl = document.getElementById("set-hitboxes") as HTMLInputElement | null;

      this.settings = {
        ...this.settings,
        graphicsQuality: (gfxEl?.value as "high" | "performance") ?? this.settings.graphicsQuality,
        highContrastTelegraphs: teleEl ? teleEl.checked : this.settings.highContrastTelegraphs,
        reducedShake: shakeEl ? shakeEl.checked : this.settings.reducedShake,
        showHitboxes: hitEl ? hitEl.checked : this.settings.showHitboxes,
      };
      this.actions.onUpdateSettings(this.settings);
    };

    const applyControls = () => {
      const nameEl = document.getElementById("set-name") as HTMLInputElement | null;
      if (nameEl?.value.trim()) {
        this.save.setPlayerName(nameEl.value);
        this.refreshPilotLine();
      }
    };

    if (tab === "audio") {
      this.modal.querySelectorAll("input").forEach((el) => el.addEventListener("change", applyAudio));
    } else if (tab === "graphics") {
      this.modal
        .querySelectorAll("input, select")
        .forEach((el) => el.addEventListener("change", applyGraphics));
    } else {
      document.getElementById("set-name")?.addEventListener("change", applyControls);
      this.modal.querySelectorAll<HTMLButtonElement>("[data-bind]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const field = btn.dataset.bind as "keyJump" | "keyDuck" | "keyRewind" | "keySurge";
          this.listeningKeyTarget = field;
          btn.textContent = "PRESS KEY...";
          btn.classList.add("listening");

          const onKey = (ev: KeyboardEvent) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (ev.code !== "Escape") {
              this.settings = { ...this.settings, [field]: ev.code };
              this.actions.onUpdateSettings(this.settings);
            }
            this.listeningKeyTarget = null;
            window.removeEventListener("keydown", onKey, true);
            this.showSettings("controls");
          };
          window.addEventListener("keydown", onKey, true);
        });
      });

      document.getElementById("set-reset-keys")?.addEventListener("click", () => {
        this.settings = {
          ...this.settings,
          keyJump: "Space",
          keyDuck: "ArrowDown",
          keyRewind: "KeyE",
          keySurge: "KeyQ",
        };
        this.actions.onUpdateSettings(this.settings);
        this.showSettings("controls");
      });
    }

    document.getElementById("modal-settings-done")?.addEventListener("click", () => {
      if (tab === "audio") applyAudio();
      else if (tab === "graphics") applyGraphics();
      else applyControls();
      this.backFromModal();
    });
  }

  private backFromModal(): void {
    if (this.lastHud?.status === "paused") this.showPauseMenu();
    else this.showMainMenu();
  }
}
