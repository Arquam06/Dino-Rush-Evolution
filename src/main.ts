import "./ui/styles.css";
import { SoundEngine } from "./audio/SoundEngine.ts";
import { GameWorld } from "./game/GameWorld.ts";
import { MultiplayerClient } from "./net/MultiplayerClient.ts";
import { SaveSystem } from "./progression/SaveSystem.ts";
import { Renderer } from "./render/Renderer.ts";
import type { SettingsState } from "./types/game.ts";
import { UIManager } from "./ui/UIManager.ts";

const SETTINGS_KEY = "dre_settings_v1";

function loadSettings(): SettingsState {
  const defaults: SettingsState = {
    soundEnabled: true,
    sfxVolume: 0.85,
    ambientVolume: 0.7,
    musicEnabled: true,
    musicVolume: 0.55,
    graphicsQuality: "high",
    reducedShake: false,
    showHitboxes: false,
    highContrastTelegraphs: true,
    keyJump: "Space",
    keyDuck: "ArrowDown",
    keyRewind: "KeyE",
    keySurge: "KeyQ",
  };
  try {
    const legacySound = localStorage.getItem("dr_sound");
    if (legacySound !== null) {
      defaults.soundEnabled = legacySound !== "false";
    }
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...(JSON.parse(raw) as Partial<SettingsState>) };
  } catch {
    return defaults;
  }
}

function saveSettings(next: SettingsState): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    localStorage.setItem("dr_sound", String(next.soundEnabled));
  } catch {
    // ignore
  }
}

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error("Missing #game-canvas element");
  }

  let settings = loadSettings();
  const save = new SaveSystem();
  const sound = new SoundEngine(settings);
  const renderer = new Renderer(canvas);

  let ui: UIManager;
  let world: GameWorld;

  const mp = new MultiplayerClient({
    onStatusChange: () => {
      ui?.onMultiplayerRoomChanged(mp.room);
    },
    onRoomUpdate: (room) => {
      ui?.onMultiplayerRoomChanged(room);
    },
    onRaceStart: (mode, env) => {
      world.setMode(mode);
      world.setEnvironment(env, false);
      world.startRun();
    },
    onRivalsUpdate: (rivals) => {
      world.setRivals(rivals);
    },
  });

  world = new GameWorld(renderer, sound, settings, {
    onHudUpdate: (hud) => {
      ui?.updateHud(hud);
    },
    onGameOver: (summary) => {
      const rewards = save.recordRun(summary);
      mp.reportFinish(summary.score, summary.distance);

      // Submit to global server leaderboard asynchronously if server is reachable
      void mp
        .submitGlobalRun({
          playerName: save.profile.playerName,
          score: summary.score,
          distance: summary.distance,
          durationSec: summary.durationSec,
          mode: summary.mode,
          environment: summary.environment,
          skinId: save.profile.selectedSkin,
          evolutionStage: summary.highestEvolution,
        })
        .then((res) => {
          const note = res.accepted
            ? "Submitted to Global Leaderboard"
            : "Saved locally (Global server offline)";
          if (world.status === "gameover") {
            ui?.showGameOver(summary, rewards, note);
          }
        });

      ui?.showGameOver(summary, rewards, "Saved locally · checking global sync...");
    },
  });

  world.setSkin(save.profile.selectedSkin);
  world.setTrail(save.profile.selectedTrail);
  world.setBestScore(save.profile.stats.bestScore);

  ui = new UIManager(save, mp, settings, {
    onStartRun: () => {
      sound.playUiClick();
      world.startRun();
    },
    onResume: () => {
      sound.playUiClick();
      world.resume();
    },
    onPause: () => {
      sound.playUiClick();
      world.pause();
    },
    onReturnMenu: () => {
      sound.playUiClick();
      world.returnToMenu();
    },
    onRewind: () => world.onRewindPress(),
    onDash: () => world.onDashPress(),
    onSelectMode: (mode) => {
      sound.playUiClick();
      world.setMode(mode);
    },
    onSelectEnvironment: (env, lockSingle) => {
      sound.playUiClick();
      world.setEnvironment(env, lockSingle);
    },
    onSelectSkin: (skinId) => {
      sound.playUiClick();
      world.setSkin(skinId);
    },
    onSelectTrail: (trailId) => {
      sound.playUiClick();
      world.setTrail(trailId);
    },
    onUpdateSettings: (next) => {
      settings = next;
      saveSettings(next);
      world.updateSettings(next);
    },
  });

  // Multiplayer telemetry stream at ~15Hz during active room races
  window.setInterval(() => {
    if (mp.connected && mp.room?.status === "racing" && world.status === "running") {
      mp.sendTelemetry(world.getLiveTelemetry());
    }
  }, 66);

  // Keyboard controls (disabled when typing inside an input element or rebinding)
  window.addEventListener("keydown", (e) => {
    if (ui.isListeningForKeybind()) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    const isJumpKey =
      e.code === settings.keyJump || e.code === "ArrowUp" || e.code === "KeyW";
    const isDuckKey = e.code === settings.keyDuck || e.code === "KeyS";
    const isRewindKey = e.code === settings.keyRewind;
    const isSurgeKey =
      e.code === settings.keySurge || e.code === "ShiftLeft" || e.code === "ShiftRight";

    if (isJumpKey || isDuckKey || ["Space", "ArrowUp", "ArrowDown"].includes(e.code)) {
      e.preventDefault();
    }
    if (isJumpKey) {
      if (!e.repeat) world.onJumpPress();
    } else if (isDuckKey) {
      world.onDuckChange(true);
    } else if (isRewindKey && !e.repeat) {
      world.onRewindPress();
    } else if (isSurgeKey && !e.repeat) {
      world.onDashPress();
    } else if (e.code === "KeyP" || e.code === "Escape") {
      if (world.status === "running") world.pause();
      else if (world.status === "paused") world.resume();
    } else if (e.code === "KeyR") {
      if (world.status === "running" || world.status === "paused" || world.status === "gameover") {
        world.startRun();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    const isJumpKey =
      e.code === settings.keyJump || e.code === "ArrowUp" || e.code === "KeyW";
    const isDuckKey = e.code === settings.keyDuck || e.code === "KeyS";
    if (isJumpKey) {
      world.onJumpRelease();
    } else if (isDuckKey) {
      world.onDuckChange(false);
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" && e.offsetY > canvas.clientHeight * 0.66) {
      world.onDuckChange(true);
    } else {
      world.onJumpPress();
    }
  });
  canvas.addEventListener("pointerup", () => {
    world.onJumpRelease();
    world.onDuckChange(false);
  });
  canvas.addEventListener("pointercancel", () => {
    world.onJumpRelease();
    world.onDuckChange(false);
  });

  const touchJump = document.getElementById("touch-jump");
  const touchDuck = document.getElementById("touch-duck");
  const touchRewind = document.getElementById("touch-rewind");
  touchJump?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    world.onJumpPress();
  });
  touchJump?.addEventListener("pointerup", () => world.onJumpRelease());
  touchDuck?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    world.onDuckChange(true);
  });
  touchDuck?.addEventListener("pointerup", () => world.onDuckChange(false));
  touchDuck?.addEventListener("pointercancel", () => world.onDuckChange(false));
  touchRewind?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    world.onRewindPress();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && world.status === "running") {
      world.pause();
    }
  });

  window.addEventListener("resize", () => {
    renderer.resize();
    world.renderOnce();
  });
}

bootstrap();
