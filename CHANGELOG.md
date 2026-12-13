# Changelog

## v1.0.0 — Initial Stable Release (DINO RUSH — EVOLUTION)

### Highlights
- **Core & Movement Engine**: TypeScript + Vite Canvas 2D runner with fixed/clamped timestep, object pooling, coyote time, jump buffering, variable jump height, slide tilt, and collision impact animation.
- **Original Mechanics**:
  - **Adaptive Evolution (5 Stages)**: Mid-run morphs unlocking Double Jump, Phase Surge (`Q`/`Shift`), Seismic Slam (`↓`), and Chrono-Ascension.
  - **Time Rewind (`E`)**: 30Hz snapshot buffer with `2.4s` rewind playback, energy charges, and anti-score-farming guards.
  - **Echo Runner**: 20Hz ghost recording and live score-delta racing against previous/best runs.
  - **Intelligent Obstacles & Fair Adaptive AI**: Patrol drones, lane-shifters, telegraphed laser traps, reactive stalkers, and combo gates with reaction floor safeguards.
  - **Risk & Reward Combos**: Near-miss bonuses, high-risk shard lanes, up to `×5.0` multiplier, and combo-shatter VFX.
- **Worlds, Events, Modes & Power-Ups**:
  - 5 parallax environments with day/night cycle and dynamic biome weather.
  - 7 telegraphed environmental events and 7 distinct power-ups.
  - 6 modes: Classic Survival, Daily Challenge, Time Attack, Echo Challenge, Evolution Challenge, and Boss Chase (**Chrono-Titan Rex**).
- **Progression & UI**:
  - First-time interactive tutorial, 12 holographic screens, live Garage dino preview, customizable keybinds, procedural Web Audio SFX + background music, XP/Levels, Daily/Weekly Missions, Achievements, Stats, and legacy `dr_*` save migration.
- **Authoritative Multiplayer & Persistence**:
  - Node.js + WebSocket (`ws`) + SQLite (`node:sqlite` with JSON fallback) backend supporting 6-character private rooms, live rival ghosts, race results, and server-validated global leaderboards.
