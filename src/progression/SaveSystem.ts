import { DINO_SKINS, TRAIL_STYLES } from "../game/constants.ts";
import type { RunSummary } from "../game/GameWorld.ts";
import type { EnvironmentId, GameModeId } from "../types/game.ts";

export interface MissionItem {
  id: string;
  title: string;
  desc: string;
  metric: "score" | "distance" | "shards" | "powerups" | "combo" | "rewinds" | "runs" | "boss";
  goal: number;
  progress: number;
  xpReward: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  xpReward: number;
}

export interface RunHistoryEntry {
  score: number;
  distance: number;
  mode: GameModeId;
  environment: EnvironmentId;
  maxCombo: number;
  highestEvolution: number;
  date: string;
}

export interface LocalBoardEntry {
  name: string;
  score: number;
  mode: GameModeId;
  skin: string;
  date: string;
}

export interface PlayerProfile {
  version: number;
  playerName: string;
  xp: number;
  level: number;
  selectedSkin: string;
  selectedTrail: string;
  dailyDate: string;
  dailyChallengeClearedDate?: string;
  dailyMissions: MissionItem[];
  weeklyKey: string;
  weeklyChallenges: MissionItem[];
  unlockedAchievements: Record<string, string>; // id -> ISO date
  stats: {
    totalRuns: number;
    bestScore: number;
    totalDistance: number;
    totalShards: number;
    totalPowerUps: number;
    bestCombo: number;
    totalRewinds: number;
    highestEvolution: number;
    bossDefeats: number;
    environmentsVisited: EnvironmentId[];
  };
  localLeaderboard: LocalBoardEntry[];
  runHistory: RunHistoryEntry[];
}

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  { id: "firstRun", title: "First Sprint", desc: "Complete your first run.", xpReward: 60 },
  { id: "collector", title: "Power Collector", desc: "Collect 5 power-ups in a single run.", xpReward: 120 },
  { id: "survivor", title: "Horizon Survivor", desc: "Reach 1,000 points in one run.", xpReward: 130 },
  { id: "speedster", title: "Hyper Velocity", desc: "Achieve a 12× combo streak.", xpReward: 160 },
  { id: "highRoller", title: "Apex Legend", desc: "Reach 2,500 personal best score.", xpReward: 220 },
  { id: "evolve3", title: "Chrono-Stalker", desc: "Evolve to Stage 3 mid-run.", xpReward: 140 },
  { id: "evolve5", title: "Quantum Leviathan", desc: "Reach final Evolution Stage 5.", xpReward: 300 },
  { id: "rewindMaster", title: "Time Bender", desc: "Use Time Rewind 5 times across runs.", xpReward: 130 },
  { id: "bossSlayer", title: "Titan Escapee", desc: "Escape the Chrono-Titan Rex in Boss Chase.", xpReward: 320 },
  { id: "biomeExplorer", title: "World Hopper", desc: "Visit all 5 environments.", xpReward: 200 },
  { id: "shardHoarder", title: "Relic Hunter", desc: "Collect 50 total relics.", xpReward: 150 },
  { id: "level5", title: "Cyber Veteran", desc: "Reach Pilot Level 5.", xpReward: 250 },
];

export interface RunCompletionRewards {
  xpEarned: number;
  leveledUpTo: number | null;
  newAchievements: AchievementDef[];
  completedMissions: MissionItem[];
  newlyUnlockedSkins: string[];
  newlyUnlockedTrails: string[];
}

const PROFILE_KEY = "dre_profile_v2";

export function xpNeededForLevel(level: number): number {
  return 240 + (level - 1) * 160;
}

function getTodayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function getWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function generateDailyMissions(dateKey: string): MissionItem[] {
  const pool: Omit<MissionItem, "progress" | "claimed">[] = [
    { id: "d_score", title: "Daily Surge", desc: "Score 900 points in one run", metric: "score", goal: 900, xpReward: 120 },
    { id: "d_shards", title: "Relic Sweep", desc: "Collect 12 relics today", metric: "shards", goal: 12, xpReward: 110 },
    { id: "d_combo", title: "Precision Flow", desc: "Hit an 8+ combo streak", metric: "combo", goal: 8, xpReward: 130 },
    { id: "d_power", title: "Overcharged", desc: "Activate 4 power-ups today", metric: "powerups", goal: 4, xpReward: 115 },
    { id: "d_dist", title: "Long Haul", desc: "Run 800m total distance today", metric: "distance", goal: 800, xpReward: 125 },
    { id: "d_rewind", title: "Temporal Shift", desc: "Use Time Rewind twice today", metric: "rewinds", goal: 2, xpReward: 110 },
  ];
  const seed = hashSeed(dateKey);
  const picked: MissionItem[] = [];
  for (let i = 0; i < 3; i++) {
    const item = pool[(seed + i * 2) % pool.length];
    picked.push({ ...item, progress: 0, claimed: false });
  }
  return picked;
}

function generateWeeklyChallenges(weekKey: string): MissionItem[] {
  const pool: Omit<MissionItem, "progress" | "claimed">[] = [
    { id: "w_runs", title: "Weekly Marathon", desc: "Complete 12 runs this week", metric: "runs", goal: 12, xpReward: 320 },
    { id: "w_dist", title: "Orbital Trek", desc: "Cover 4,500m total distance", metric: "distance", goal: 4500, xpReward: 350 },
    { id: "w_shards", title: "Vault Collector", desc: "Gather 75 relics this week", metric: "shards", goal: 75, xpReward: 300 },
    { id: "w_boss", title: "Titan Challenger", desc: "Escape the Boss Chase once", metric: "boss", goal: 1, xpReward: 420 },
  ];
  const seed = hashSeed(weekKey);
  const picked: MissionItem[] = [];
  for (let i = 0; i < 3; i++) {
    const item = pool[(seed + i) % pool.length];
    picked.push({ ...item, progress: 0, claimed: false });
  }
  return picked;
}

export class SaveSystem {
  public profile: PlayerProfile;

  constructor() {
    this.profile = this.loadAndMigrate();
  }

  private safeRead(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeWrite(key: string, val: string): void {
    try {
      localStorage.setItem(key, val);
    } catch {
      // ignore storage errors
    }
  }

  private loadAndMigrate(): PlayerProfile {
    const today = getTodayKey();
    const week = getWeekKey();

    try {
      const raw = this.safeRead(PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PlayerProfile;
        if (parsed.dailyDate !== today) {
          parsed.dailyDate = today;
          parsed.dailyMissions = generateDailyMissions(today);
        }
        if (parsed.weeklyKey !== week) {
          parsed.weeklyKey = week;
          parsed.weeklyChallenges = generateWeeklyChallenges(week);
        }
        return parsed;
      }
    } catch {
      // fall through to fresh / legacy migration
    }

    // Migrate legacy dr_* data if present
    const legacyBest = Number(this.safeRead("dr_best") ?? "0") || 0;
    const legacyRuns = Number(this.safeRead("dr_runs") ?? "0") || 0;
    const legacyName = (this.safeRead("dr_player") ?? "Runner").slice(0, 16) || "Runner";
    const legacySkin = this.safeRead("dr_char") ?? "rex";

    let legacyBoard: LocalBoardEntry[] = [];
    try {
      const rawBoard = this.safeRead("dr_board");
      if (rawBoard) {
        const arr = JSON.parse(rawBoard) as Array<{
          name?: string;
          score?: number;
          char?: string;
          date?: string;
        }>;
        legacyBoard = arr.slice(0, 10).map((entry) => ({
          name: String(entry.name || legacyName).slice(0, 16),
          score: Number(entry.score) || 0,
          mode: "classic",
          skin: String(entry.char || "rex"),
          date: String(entry.date || today),
        }));
      }
    } catch {
      legacyBoard = [];
    }

    const legacyAchMap: Record<string, string> = {};
    try {
      const rawAch = this.safeRead("dr_ach");
      if (rawAch) {
        const parsed = JSON.parse(rawAch) as Record<string, boolean>;
        for (const [k, v] of Object.entries(parsed)) {
          if (v) legacyAchMap[k] = today;
        }
      }
    } catch {
      // ignore
    }

    const fresh: PlayerProfile = {
      version: 2,
      playerName: legacyName,
      xp: legacyRuns * 40,
      level: 1,
      selectedSkin: DINO_SKINS.some((s) => s.id === legacySkin) ? legacySkin : "rex",
      selectedTrail: TRAIL_STYLES[0].id,
      dailyDate: today,
      dailyMissions: generateDailyMissions(today),
      weeklyKey: week,
      weeklyChallenges: generateWeeklyChallenges(week),
      unlockedAchievements: legacyAchMap,
      stats: {
        totalRuns: legacyRuns,
        bestScore: legacyBest,
        totalDistance: 0,
        totalShards: 0,
        totalPowerUps: 0,
        bestCombo: 0,
        totalRewinds: 0,
        highestEvolution: 1,
        bossDefeats: 0,
        environmentsVisited: ["ancient_lost_world"],
      },
      localLeaderboard: legacyBoard,
      runHistory: [],
    };
    this.recomputeLevel(fresh);
    this.save(fresh);
    return fresh;
  }

  private recomputeLevel(profile: PlayerProfile): number | null {
    const startLevel = profile.level;
    let remaining = profile.xp;
    let lvl = 1;
    while (remaining >= xpNeededForLevel(lvl)) {
      remaining -= xpNeededForLevel(lvl);
      lvl += 1;
    }
    profile.level = lvl;
    return lvl > startLevel ? lvl : null;
  }

  getLevelProgress(): { level: number; currentXp: number; neededXp: number; ratio: number } {
    let remaining = this.profile.xp;
    let lvl = 1;
    while (remaining >= xpNeededForLevel(lvl)) {
      remaining -= xpNeededForLevel(lvl);
      lvl += 1;
    }
    const needed = xpNeededForLevel(lvl);
    return {
      level: lvl,
      currentXp: remaining,
      neededXp: needed,
      ratio: Math.min(1, remaining / needed),
    };
  }

  save(profile = this.profile): void {
    this.profile = profile;
    this.safeWrite(PROFILE_KEY, JSON.stringify(profile));
    this.safeWrite("dr_best", String(profile.stats.bestScore));
    this.safeWrite("dr_runs", String(profile.stats.totalRuns));
    this.safeWrite("dr_player", profile.playerName);
    this.safeWrite("dr_char", profile.selectedSkin);
  }

  isDailyChallengeClearedToday(): boolean {
    return this.profile.dailyChallengeClearedDate === getTodayKey();
  }

  setPlayerName(name: string): void {
    const clean = name.trim().replace(/[<>]/g, "").slice(0, 16);
    if (!clean) return;
    this.profile.playerName = clean;
    this.save();
  }

  selectSkin(skinId: string): boolean {
    const skin = DINO_SKINS.find((s) => s.id === skinId);
    if (!skin || this.profile.level < skin.unlockLevel) return false;
    this.profile.selectedSkin = skinId;
    this.save();
    return true;
  }

  selectTrail(trailId: string): boolean {
    const trail = TRAIL_STYLES.find((t) => t.id === trailId);
    if (!trail || this.profile.level < trail.unlockLevel) return false;
    this.profile.selectedTrail = trailId;
    this.save();
    return true;
  }

  recordRun(summary: RunSummary): RunCompletionRewards {
    const p = this.profile;
    const today = getTodayKey();
    const prevLevel = p.level;

    p.stats.totalRuns += 1;
    if (summary.score > p.stats.bestScore) p.stats.bestScore = summary.score;
    p.stats.totalDistance += summary.distance;
    p.stats.totalShards += summary.shardsCollected;
    p.stats.totalPowerUps += summary.powerUpsCollected;
    if (summary.maxCombo > p.stats.bestCombo) p.stats.bestCombo = summary.maxCombo;
    p.stats.totalRewinds += summary.rewindsUsed;
    if (summary.highestEvolution > p.stats.highestEvolution) {
      p.stats.highestEvolution = summary.highestEvolution;
    }
    if (summary.bossDefeated) p.stats.bossDefeats += 1;

    for (const env of summary.environmentsVisited) {
      if (!p.stats.environmentsVisited.includes(env)) {
        p.stats.environmentsVisited.push(env);
      }
    }

    // Run history (keep latest 20)
    p.runHistory.unshift({
      score: summary.score,
      distance: summary.distance,
      mode: summary.mode,
      environment: summary.environment,
      maxCombo: summary.maxCombo,
      highestEvolution: summary.highestEvolution,
      date: today,
    });
    p.runHistory = p.runHistory.slice(0, 20);

    // Local Top-10 leaderboard
    p.localLeaderboard.push({
      name: p.playerName,
      score: summary.score,
      mode: summary.mode,
      skin: p.selectedSkin,
      date: today,
    });
    p.localLeaderboard.sort((a, b) => b.score - a.score);
    p.localLeaderboard = p.localLeaderboard.slice(0, 10);

    // Update Daily Missions & Weekly Challenges
    const completedMissions: MissionItem[] = [];
    const applyMissionProgress = (m: MissionItem) => {
      if (m.claimed) return;
      switch (m.metric) {
        case "score":
          m.progress = Math.max(m.progress, summary.score);
          break;
        case "combo":
          m.progress = Math.max(m.progress, summary.maxCombo);
          break;
        case "distance":
          m.progress += summary.distance;
          break;
        case "shards":
          m.progress += summary.shardsCollected;
          break;
        case "powerups":
          m.progress += summary.powerUpsCollected;
          break;
        case "rewinds":
          m.progress += summary.rewindsUsed;
          break;
        case "runs":
          m.progress += 1;
          break;
        case "boss":
          if (summary.bossDefeated) m.progress += 1;
          break;
      }
      if (m.progress >= m.goal && !m.claimed) {
        m.progress = m.goal;
        m.claimed = true;
        completedMissions.push(m);
      }
    };

    p.dailyMissions.forEach(applyMissionProgress);
    p.weeklyChallenges.forEach(applyMissionProgress);

    // Base XP + mission XP + Daily Challenge clear bonus
    let dailyBonus = 0;
    if (
      summary.mode === "daily_challenge" &&
      summary.score >= 400 &&
      p.dailyChallengeClearedDate !== today
    ) {
      p.dailyChallengeClearedDate = today;
      dailyBonus = 150;
    }

    let xpEarned =
      25 +
      Math.floor(summary.score / 22) +
      summary.maxCombo * 3 +
      dailyBonus +
      (summary.bossDefeated ? 180 : 0);
    for (const m of completedMissions) {
      xpEarned += m.xpReward;
    }

    // Check Achievements
    const checks: Record<string, boolean> = {
      firstRun: p.stats.totalRuns >= 1,
      collector: summary.powerUpsCollected >= 5,
      survivor: summary.score >= 1000,
      speedster: summary.maxCombo >= 12,
      highRoller: p.stats.bestScore >= 2500,
      evolve3: summary.highestEvolution >= 3,
      evolve5: summary.highestEvolution >= 5,
      rewindMaster: p.stats.totalRewinds >= 5,
      bossSlayer: p.stats.bossDefeats >= 1,
      biomeExplorer: p.stats.environmentsVisited.length >= 5,
      shardHoarder: p.stats.totalShards >= 50,
      level5: p.level >= 5,
    };

    const newAchievements: AchievementDef[] = [];
    for (const def of ACHIEVEMENT_DEFS) {
      if (!p.unlockedAchievements[def.id] && checks[def.id]) {
        p.unlockedAchievements[def.id] = today;
        newAchievements.push(def);
        xpEarned += def.xpReward;
      }
    }

    p.xp += xpEarned;
    const leveledUpTo = this.recomputeLevel(p);
    // Re-check level5 if they just crossed level 5
    if (p.level >= 5 && !p.unlockedAchievements["level5"]) {
      const def = ACHIEVEMENT_DEFS.find((a) => a.id === "level5");
      if (def) {
        p.unlockedAchievements["level5"] = today;
        newAchievements.push(def);
      }
    }

    const newlyUnlockedSkins = DINO_SKINS.filter(
      (s) => s.unlockLevel > prevLevel && s.unlockLevel <= p.level
    ).map((s) => s.name);
    const newlyUnlockedTrails = TRAIL_STYLES.filter(
      (t) => t.unlockLevel > prevLevel && t.unlockLevel <= p.level
    ).map((t) => t.name);

    this.save(p);

    return {
      xpEarned,
      leveledUpTo,
      newAchievements,
      completedMissions,
      newlyUnlockedSkins,
      newlyUnlockedTrails,
    };
  }
}
