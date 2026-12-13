# DINO RUSH — EVOLUTION: Architecture & Implementation Plan

## 1. Existing Project Inspection Summary
The original `dino-rush` project is a retro endless runner consisting of:
- `index.html` (113 lines): Inline HTML/CSS/JS Canvas 2D endless runner (`960×340` logical resolution, `G=275`). Includes 4 cosmetic dino skins (`rex`, `ember`, `frost`, `shadow`), 4 rotating environments (`DUSTLAND`, `NEON CITY`, `FROST PEAK`, `JUNGLE RUINS`), 2 obstacle types (`cactus`, `bird`), 3 power-ups (`shield`, `magnet`, `double`), Web Audio API SFX, localStorage persistence (`dr_*` keys), local top-10 leaderboard, basic missions/achievements, and an optional WebSocket ghost client.
- `server.js` (45 lines): Minimal `ws` relay server on port `3000` broadcasting transient player positions.
- `package.json` & `README.md`: Node.js project with `ws@^8.18.0`.

All original files have been preserved untouched in `backup/retro-v1/`.

## 2. Target Architecture

### Frontend (`src/`)
- **TypeScript + Vite + Modular Canvas 2D Engine**:
  - `src/types/game.ts`: Core type contracts for game states, modes, environments, obstacles, events, evolution stages, rewind snapshots, echo frames, multiplayer packets, and save profiles.
  - `src/engine/`:
    - `Pool.ts`: Object pooling for particles, collectibles, projectiles, and obstacles.
    - `TimeRewind.ts`: Ring buffer storing deterministic world snapshots (~6 seconds at 30Hz) with energy charges, cinematic rewind playback, and anti-score-farming protection (`maxReachedScore` high-water mark + already-collected item tracking).
    - `EchoRecorder.ts`: Records compressed player trajectory frames (`t`, `x`, `y`, `vy`, `duck`, `evoStage`, `score`) and replays the previous/best run as a holographic ghost with live score delta HUD.
    - `AdaptiveAI.ts`: Tracks rolling survival duration, jump success rate, collision frequency, and combo strength to tune spawn cadence and pattern complexity within guaranteed fair reaction windows.
    - `Collision.ts`: Forgiving inner-bounds AABB + near-miss zone detection + Phase Shift filtering.
  - `src/game/`:
    - `DinoEntity.ts`: Articulated player physics, responsive jump/variable jump height, fast-fall/duck, double-jump (Stage 2+), air dash / phase surge (Stage 3+), ground slam shockwave (Stage 4+), and Gravity Flip support.
    - `ObstacleManager.ts`: Intelligent hazards (horizontal patrol drones, lane-shifting hover-mines, laser/spike traps with clear warning telegraphs, player-reactive jumper stalkers, and rare multi-tier patterns with risk/reward collectible arcs).
    - `EventDirector.ts`: 7 dynamic world events (Meteor Shower, Electric Storm, Gravity Distortion, Sandstorm, Low Visibility Blackout, Time Dilation, Collapsing Terrain) with pre-event alerts and fair counterplay.
    - `BossDirector.ts`: Boss Chase mode featuring the pursuing **CHRONO-TITAN REX** with telegraphed Plasma Barrage, Seismic Leap, Laser Sweep, and a timed Final Escape Sequence.
    - `PowerUpManager.ts`: 7 abilities (Time Rewind Charge, Energy Shield, Gravity Flip, Magnetic Collector, Slow Motion, Double Score, Phase Shift) with cooldowns, durations, and HUD indicators.
    - `ComboSystem.ts`: Tracks consecutive dodges & near-misses, dynamic combo multiplier (`×1` to `×8`), high-risk aerial coin/shard lanes, and shatter animation on hit.
    - `EvolutionSystem.ts`: 5 evolutionary forms (`Proto-Hatchling`, `Cyber-Raptor`, `Chrono-Stalker`, `Apex Mecha-Rex`, `Quantum Leviathan`) unlocking visual morphs and active/passive abilities with saved progression.
    - `GameWorld.ts`: Fixed/clamped delta simulation coordinating all 5 modes (`Classic Survival`, `Time Attack`, `Echo Challenge`, `Evolution Challenge`, `Boss Chase`).
  - `src/render/`:
    - `Renderer.ts`: HiDPI scaled Canvas renderer with dynamic lighting, additive energy glow, rewind chromatic pulse, and camera shake.
    - `EnvironmentRenderer.ts`: 5 multi-layer parallax worlds (`Ancient Lost World`, `Cyber Jungle`, `Volcanic Wasteland`, `Frozen Planet`, `Abandoned Future City`) with atmospheric particles and smooth cross-fade transitions.
    - `DinoRenderer.ts`: Procedural articulated dinosaur skeleton with animated limbs, tail, jaw, cybernetic armor plates, energy wings/crests per evolution stage, custom skins, and motion trails.
    - `ObstacleRenderer.ts`, `BossRenderer.ts`: Detailed hazard & boss rendering with readable danger telegraphs.
  - `src/audio/SoundEngine.ts`: Web Audio API layered sound synthesis + per-biome ambient drone/pulse + volume controls.
  - `src/progression/SaveSystem.ts`: Versioned `localStorage` persistence with automatic migration from legacy `dr_*` keys, XP/Levels, Daily Missions, Weekly Challenges, Achievements, Unlockable Skins & Trails, Stats, and Run History.
  - `src/net/MultiplayerClient.ts`: WebSocket + REST client supporting live room creation, 6-character join codes, friend races, real-time rival ghosts, race countdown/results, and server-validated global leaderboards.
  - `src/ui/UIManager.ts`: Full 12-screen holographic interface (Main Menu, Character Garage, Mode Select, Environment Select, Gameplay HUD, Pause Menu, Game Over, Evolution Lab, Achievements & Missions, Leaderboard, Multiplayer Lobby, Settings).

### Backend (`server/`)
- **Node.js HTTP + WebSocket Server (`server/index.mjs`)**:
  - Serves REST API (`/api/health`, `/api/leaderboard`, `/api/runs`, `/api/rooms`) and WebSocket `/ws` endpoint.
  - Persistent storage via Node's built-in `node:sqlite` (`DatabaseSync`) stored in `data/dino_rush.sqlite`, with automatic JSON fallback if `node:sqlite` is unavailable.
  - Private room creation & 6-character join codes (`RoomManager`), synchronized race start/finish, live rival telemetry broadcast, and server-side score plausibility validation (`Validator`) before persisting to the global leaderboard.

## 3. Phased Execution Plan
1. **Phase 1**: Inspect existing codebase, create `backup/retro-v1/`, write architecture plan, initialize TypeScript + Vite tooling.
2. **Phase 2**: Core engine (`Pool`, `Collision`, `GameWorld`), articulated `DinoEntity`/`DinoRenderer`, dark futuristic UI shell, audio engine, and responsive controls.
3. **Phase 3**: Adaptive Evolution System (5 forms + abilities), Time Rewind (snapshot buffer + anti-farm), Echo Runner (recording + ghost race + delta HUD), Combo System, and Intelligent Obstacles.
4. **Phase 4**: 5 Detailed Environments + smooth transitions, 7 Environmental Events, 7 Power-ups, Boss Chase mode, and all 5 Game Modes.
5. **Phase 5**: Progression & Meta-Game (XP/Levels, Daily/Weekly Missions, Achievements, Skins/Trails Garage, Stats, Run History, all 12 polished UI screens + legacy save migration).
6. **Phase 6**: Authoritative Node.js + WebSocket + SQLite multiplayer backend (rooms, join codes, live friend races, race results, server-validated global leaderboard) + local dev mode indicator.
7. **Phase 7**: Automated unit & integration testing, build verification, performance optimization, and comprehensive `README.md`.
