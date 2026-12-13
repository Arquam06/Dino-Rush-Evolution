import assert from "node:assert/strict";
import test from "node:test";
import { SaveSystem } from "../src/progression/SaveSystem.ts";

test("SaveSystem awards XP, levels up, unlocks achievements, and updates missions", () => {
  const save = new SaveSystem();
  const initialRuns = save.profile.stats.totalRuns;

  const rewards = save.recordRun({
    score: 2600,
    distance: 1400,
    shardsCollected: 18,
    powerUpsCollected: 5,
    maxCombo: 14,
    highestEvolution: 4,
    rewindsUsed: 2,
    bossDefeated: true,
    environmentsVisited: [
      "ancient_lost_world",
      "cyber_jungle",
      "volcanic_wasteland",
      "frozen_planet",
      "abandoned_future_city",
    ],
    durationSec: 72,
    mode: "boss_chase",
    environment: "ancient_lost_world",
  });

  assert.equal(save.profile.stats.totalRuns, initialRuns + 1);
  assert.ok(rewards.xpEarned > 500);
  assert.ok(save.profile.level >= 2);
  assert.ok(rewards.newAchievements.some((a) => a.id === "bossSlayer"));
  assert.ok(rewards.newAchievements.some((a) => a.id === "biomeExplorer"));
  assert.equal(save.profile.runHistory.length, 1);
  assert.equal(save.profile.localLeaderboard[0].score, 2600);
});

test("SaveSystem enforces level gating on unlockable skins and trails", () => {
  const save = new SaveSystem();
  save.profile.level = 1;
  assert.equal(save.selectSkin("quantum_jade"), false);
  assert.equal(save.selectSkin("rex"), true);

  save.profile.level = 6;
  assert.equal(save.selectSkin("quantum_jade"), true);
  assert.equal(save.selectTrail("emerald_pulse"), true);
});

test("SaveSystem awards Daily Challenge first-clear XP bonus once per day", () => {
  const save = new SaveSystem();
  assert.equal(save.isDailyChallengeClearedToday(), false);

  const first = save.recordRun({
    score: 520,
    distance: 280,
    shardsCollected: 5,
    powerUpsCollected: 1,
    maxCombo: 4,
    highestEvolution: 2,
    rewindsUsed: 0,
    bossDefeated: false,
    environmentsVisited: ["cyber_jungle"],
    durationSec: 20,
    mode: "daily_challenge",
    environment: "cyber_jungle",
  });
  assert.equal(save.isDailyChallengeClearedToday(), true);

  const second = save.recordRun({
    score: 520,
    distance: 280,
    shardsCollected: 5,
    powerUpsCollected: 1,
    maxCombo: 4,
    highestEvolution: 2,
    rewindsUsed: 0,
    bossDefeated: false,
    environmentsVisited: ["cyber_jungle"],
    durationSec: 20,
    mode: "daily_challenge",
    environment: "cyber_jungle",
  });
  assert.ok(first.xpEarned > second.xpEarned);
});
