import assert from "node:assert/strict";
import test from "node:test";
import { isNearMiss, rectsIntersect, shrinkRect } from "../src/engine/Collision.ts";
import { ObjectPool } from "../src/engine/Pool.ts";
import { GROUND_Y, PHYSICS } from "../src/game/constants.ts";
import { DinoEntity } from "../src/game/DinoEntity.ts";

test("ObjectPool acquires, tracks active count, and releases cleanly", () => {
  const pool = new ObjectPool(() => ({ active: false, val: 0 }), 3);
  assert.equal(pool.countActive, 0);

  const a = pool.acquire((item) => {
    item.val = 10;
  });
  const b = pool.acquire((item) => {
    item.val = 20;
  });
  assert.ok(a && b);
  assert.equal(pool.countActive, 2);

  pool.release(a);
  assert.equal(pool.countActive, 1);

  pool.releaseAll();
  assert.equal(pool.countActive, 0);
});

test("Collision detects intersection and near-miss zones accurately", () => {
  const player = { x: 100, y: 200, w: 40, h: 50 };
  const closeObs = { x: 148, y: 210, w: 30, h: 40 };
  const hitObs = { x: 120, y: 210, w: 30, h: 40 };

  assert.equal(rectsIntersect(player, closeObs), false);
  assert.equal(isNearMiss(player, closeObs, 20), true);
  assert.equal(rectsIntersect(player, hitObs), true);
  assert.equal(shrinkRect(player, 4, 5).w, 32);
});

test("DinoEntity executes jump, variable jump cut, and landing physics", () => {
  const dino = new DinoEntity();
  assert.equal(dino.state.grounded, true);

  let jumped = false;
  dino.requestJump();
  dino.update(0.016, PHYSICS.baseSpeed, () => {
    jumped = true;
  });
  assert.equal(jumped, true);
  assert.equal(dino.state.grounded, false);
  assert.ok(dino.state.vy < 0);

  const prevVy = dino.state.vy;
  dino.releaseJump();
  assert.ok(dino.state.vy > prevVy);

  // Simulate falling back to ground
  for (let i = 0; i < 60; i++) {
    dino.update(0.02, PHYSICS.baseSpeed);
  }
  assert.equal(dino.state.grounded, true);
  assert.equal(dino.state.y, GROUND_Y - PHYSICS.dinoHeight);
});
