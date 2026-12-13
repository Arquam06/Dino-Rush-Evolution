import assert from "node:assert/strict";
import test from "node:test";
import { AdaptiveDifficultyAI } from "../src/engine/AdaptiveAI.ts";
import { EchoRecorder } from "../src/engine/EchoRecorder.ts";
import { ObjectPool } from "../src/engine/Pool.ts";
import { TimeRewindSystem } from "../src/engine/TimeRewind.ts";
import { ComboSystem } from "../src/game/ComboSystem.ts";
import { CANVAS_W, GROUND_Y } from "../src/game/constants.ts";
import { DinoEntity } from "../src/game/DinoEntity.ts";
import { EvolutionSystem } from "../src/game/EvolutionSystem.ts";
import { ObstacleManager } from "../src/game/ObstacleManager.ts";
import type { ObstacleEntity } from "../src/types/game.ts";

test("EvolutionSystem advances across all 5 stages at thresholds", () => {
  const evo = new EvolutionSystem();
  evo.resetRun(1);
  assert.equal(evo.currentStage, 1);

  const s2 = evo.update(0.016, 460);
  assert.equal(s2?.stage, 2);
  assert.equal(evo.currentStage, 2);

  const s4 = evo.update(0.016, 2500);
  assert.equal(s4?.stage, 4);

  const s5 = evo.update(0.016, 4300);
  assert.equal(s5?.stage, 5);
  assert.equal(evo.getNextStageMeta(), null);
});

test("TimeRewindSystem rewinds state and prevents duplicate shard rewards", () => {
  const rewind = new TimeRewindSystem();
  const dino = new DinoEntity();

  // Feed 3 seconds of snapshots at ~30Hz
  for (let i = 0; i < 90; i++) {
    const t = i / 30;
    dino.state.y = GROUND_Y - 62 - (i % 10);
    rewind.capture(1 / 30, {
      elapsed: t,
      scroll: t * 400,
      speed: 400,
      score: t * 50,
      distance: t * 22,
      evolutionStage: 1,
      combo: 2,
      comboTimer: 3.0,
      dino: dino.state,
      obstacles: [],
      collectibles: [],
    });
  }

  assert.equal(rewind.markCollectibleClaimed(42), true);
  assert.equal(rewind.markCollectibleClaimed(42), false); // Duplicate reward blocked!

  assert.equal(rewind.canRewind(), true);
  const started = rewind.startRewind();
  assert.equal(started, true);
  assert.equal(rewind.charges, 1);

  let finalSnap = null;
  for (let i = 0; i < 20; i++) {
    const res = rewind.stepRewind(0.05);
    if (res.done) {
      finalSnap = res.frame;
      break;
    }
  }
  assert.ok(finalSnap);
  assert.ok(finalSnap.elapsed < 1.2);
  assert.equal(rewind.isRewinding, false);
});

test("EchoRecorder interpolates ghost trajectory frames cleanly", () => {
  const echo = new EchoRecorder();
  echo.setPlaybackFrames(
    [
      { t: 0, x: 136, y: 282, ducking: false, gravityInverted: false, evolutionStage: 1, score: 0 },
      { t: 1, x: 136, y: 200, ducking: false, gravityInverted: false, evolutionStage: 2, score: 100 },
    ],
    "BEST ECHO"
  );

  const mid = echo.sampleAt(0.5, 40);
  assert.ok(mid);
  assert.equal(Math.round(mid.y), 241);
  assert.equal(mid.score, 50);
  assert.equal(mid.label, "BEST ECHO");
});

test("ComboSystem scales multipliers and breaks cleanly on collision", () => {
  const combo = new ComboSystem();
  assert.equal(combo.getMultiplier(), 1);

  combo.registerDodge(true); // +2
  combo.registerDodge(false); // +1 -> 3
  assert.equal(combo.combo, 3);
  assert.equal(combo.getMultiplier(), 1.5);

  combo.registerShard(true); // +2
  combo.registerDodge(false); // +1 -> 6
  assert.equal(combo.getMultiplier(), 2.0);

  const lost = combo.breakCombo();
  assert.equal(lost, 6);
  assert.equal(combo.combo, 0);
  assert.equal(combo.maxComboThisRun, 6);
});

test("AdaptiveDifficultyAI enforces fair spawn delay floor and bounded intensity", () => {
  const ai = new AdaptiveDifficultyAI();
  const intensity = ai.getIntensityFactor(120, 25);
  assert.ok(intensity >= 0.8 && intensity <= 1.24);

  const delay = ai.computeFairSpawnDelay(880, 120, intensity);
  assert.ok(delay >= 0.66, `Expected delay >= 0.66, got ${delay}`);
});

test("ObstacleManager telegraphs traps before arming", () => {
  const manager = new ObstacleManager();
  const dino = new DinoEntity();
  const pool = new ObjectPool<ObstacleEntity>(
    () => ({
      active: false,
      id: 1,
      kind: "laser_trap",
      behavior: "telegraph_trap",
      x: CANVAS_W * 0.7,
      y: GROUND_Y - 82,
      w: 26,
      h: 82,
      baseY: GROUND_Y - 82,
      vx: 0,
      vy: 0,
      phase: 0,
      warnTimer: 0.5,
      warnDuration: 0.5,
      armed: false,
      reacted: false,
      passed: false,
      nearMissAwarded: false,
      phaseable: true,
      color: "#3b1728",
      accent: "#ff5a6e",
      laneTargetY: GROUND_Y - 82,
    }),
    2
  );

  const obs = pool.acquire(() => {});
  assert.ok(obs);
  assert.equal(obs.armed, false);

  manager.updateObstacle(obs, 0.25, 390, dino.state);
  assert.equal(obs.armed, false); // Still warning!

  manager.updateObstacle(obs, 0.3, 390, dino.state);
  assert.equal(obs.armed, true); // Now armed after warning completed!
});
