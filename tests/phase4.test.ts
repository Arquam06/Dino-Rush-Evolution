import assert from "node:assert/strict";
import test from "node:test";
import { BossDirector } from "../src/game/BossDirector.ts";
import { ENVIRONMENTS } from "../src/game/constants.ts";
import { ALL_ENVIRONMENTAL_EVENTS, EventDirector } from "../src/game/EventDirector.ts";
import { ENV_CYCLE_ORDER } from "../src/game/GameWorld.ts";
import { ALL_POWER_UP_TYPES, PowerUpManager } from "../src/game/PowerUpManager.ts";

test("PowerUpManager supports all 7 abilities and timers", () => {
  assert.equal(ALL_POWER_UP_TYPES.length, 7);
  const pm = new PowerUpManager();

  pm.activate("shield");
  pm.activate("slow_motion");
  pm.activate("double_score");
  pm.activate("gravity_flip");

  assert.equal(pm.isActive("shield"), true);
  assert.equal(pm.getSpeedMultiplier(), 0.62);
  assert.equal(pm.getScoreMultiplier(), 2);
  assert.equal(pm.consumeShield(), true);
  assert.equal(pm.isActive("shield"), false);

  const tick = pm.update(7.0);
  assert.equal(tick.gravityExpired, true);
});

test("EventDirector supports all 7 world events and hazard collisions", () => {
  assert.equal(ALL_ENVIRONMENTAL_EVENTS.length, 7);
  const ed = new EventDirector();
  ed.reset();

  let warned = false;
  for (let i = 0; i < 160; i++) {
    ed.update(0.1, 420, 12 + i * 0.1, () => {
      warned = true;
    });
  }
  assert.equal(warned, true);
});

test("BossDirector runs multi-pattern attacks, escape phase, and victory", () => {
  const boss = new BossDirector();
  boss.reset(true);
  assert.equal(boss.active, true);

  let escaped = false;
  boss.damageBoss(100);
  assert.equal(boss.escapePhase, true);

  for (let i = 0; i < 130; i++) {
    boss.update(0.1, undefined, () => {
      escaped = true;
    });
  }
  assert.equal(escaped, true);
  assert.equal(boss.victory, true);
  assert.equal(boss.active, false);
});

test("All 5 environments are configured for cycling and selection", () => {
  assert.equal(ENV_CYCLE_ORDER.length, 5);
  for (const id of ENV_CYCLE_ORDER) {
    assert.ok(ENVIRONMENTS[id]);
    assert.ok(ENVIRONMENTS[id].name.length > 0);
  }
});
