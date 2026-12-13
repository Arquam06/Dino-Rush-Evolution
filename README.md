# DINO RUSH — EVOLUTION (`v1.0.0`)

A next-generation intelligent endless survival runner combining prehistoric cyber-aesthetics with **Adaptive Evolution**, **Time Rewind**, **Echo Ghost Racing**, **Dynamic Environmental Events**, **Boss Chases**, and **Real-Time WebSocket Multiplayer**.

> The original retro project is preserved untouched in [`backup/retro-v1/`](./backup/retro-v1/).

---

## Project Overview

**DINO RUSH — EVOLUTION** transforms a classic endless runner into a tactical, replayable arcade survival game. Runs are powered by a deterministic TypeScript Canvas 2D engine with object pooling, procedural Web Audio synthesis (SFX + biome ambience + background music), fair adaptive difficulty, persistent progression, and an optional authoritative Node.js + WebSocket + SQLite backend.

---

## Features

### Core Gameplay & Original Mechanics
- **Adaptive Evolution (5 Stages)**: Evolve mid-run by crossing score milestones:
  1. **Proto-Hatchling** (`0+`): Kinetic Reflex (coyote time, jump buffer, variable jump, fast-fall)
  2. **Cyber-Raptor** (`450+`): **Aero Thruster** (Double Jump)
  3. **Chrono-Stalker** (`1,200+`): **Phase Surge** (`Q` / `Shift` kinetic air-dash)
  4. **Apex Mecha-Rex** (`2,400+`): **Seismic Slam** (`↓` fast-fall shockwave shatters nearby traps)
  5. **Quantum Leviathan** (`4,200+`): **Chrono-Ascension** (Triple Jump + glide + faster Time Rewind recharge)
- **Time Rewind (`E`)**: 30Hz circular snapshot buffer restoring exact player, obstacle, and collectible states `2.4s` back with energy charges, emergency Chrono-Save on collision, and anti-score-farming protection.
- **Echo Runner**: 20Hz trajectory recording (`localStorage`) that replays your previous or best run as a translucent ghost with live score delta.
- **Intelligent Dynamic Obstacles**: Static monoliths, horizontal patrol drones, telegraphed lane-shifters, pre-warning laser traps, reactive stalkers, and high-risk combo gates.
- **Risk & Reward Combo System**: Consecutive dodges, near-miss bonuses, and high-risk shard arcs scale up to a `×5.0` multiplier, with a combo-shatter animation on collision.
- **Fair Adaptive Difficulty**: Analyzes survival duration, jump success, collision frequency, and combo streaks within `[0.80, 1.24]` while enforcing a physical reaction floor (`>= 0.66s`).

### Worlds, Events, Power-Ups & Modes
- **5 Parallax Environments**: *Ancient Lost World*, *Cyber Jungle*, *Volcanic Wasteland*, *Frozen Planet*, and *Abandoned Future City* — featuring a continuous **Day / Dusk / Night cycle**, **dynamic biome weather**, unique collectibles, and smooth cross-fade transitions.
- **7 Environmental Events**: *Meteor Shower*, *Electric Storm*, *Gravity Distortion*, *Sandstorm*, *Low Visibility*, *Time Dilation*, and *Collapsing Terrain* (all telegraphed `2.0s` ahead).
- **7 Power-Ups**: *Chrono Cell (+1 Rewind)*, *Energy Shield*, *Gravity Flip*, *Magnetic Collector*, *Slow Motion*, *Double Score*, and *Phase Shift*.
- **6 Game Modes**: *Classic Survival*, *Daily Challenge* (seeded daily biome + `+150 XP` first-clear bonus), *Time Attack (90s)*, *Echo Challenge*, *Evolution Challenge*, and *Boss Chase* (**Chrono-Titan Rex** + Final Hyper-Gate Escape).

### Progression, UI & Multiplayer
- **Progression & Legacy Migration**: Automatically imports legacy `dr_*` `localStorage` data. Tracks XP, Pilot Levels, unlockable skins & motion trails, Daily Missions, Weekly Challenges, 12 Achievements, Personal Stats, Run History, and Local Top-10 Leaderboard.
- **12 Holographic Screens**: Animated Main Menu, Interactive First-Time Tutorial, Character Garage (with live canvas preview), Mode Select, World Select, Gameplay HUD, Pause Menu, Game Over, Evolution Lab, Missions/Achievements/Stats, Local & Global Leaderboards, Multiplayer Lobby, and 3-Tab Settings (Audio & Music, Graphics, Controls & Profile).
- **Real WebSocket Multiplayer & SQLite Leaderboard (`server/`)**:
  - Private rooms with 6-character join codes, ready toggles, synchronized friend race starts, live rival ghosts, and ranked race results.
  - Server-side run plausibility validation (`POST /api/runs`) and persistent SQLite leaderboard (`GET /api/leaderboard`).

---

## Technologies Used

- **Frontend**: TypeScript, Vite, HTML5 Canvas 2D, CSS3, Web Audio API
- **Backend**: Node.js, `ws` (WebSockets), `node:sqlite` (`DatabaseSync` with JSON fallback)
- **Testing**: Node.js built-in test runner (`node --test`)

---

## Controls

| Action | Keyboard (Default, Rebindable) | Mouse / Touch |
| --- | --- | --- |
| Jump / Double Jump | `Space` / `↑` / `W` | Tap stage or `JUMP` button |
| Duck / Slide / Seismic Slam | `↓` / `S` | Hold lower stage or `DUCK` button |
| Time Rewind | `E` | `REWIND` button / HUD pill |
| Phase Surge Dash (Stage 3+) | `Q` / `Shift` | `⚡ SURGE` HUD pill |
| Pause / Resume | `P` / `Esc` | `Pause` button |
| Quick Restart | `R` | `Run Again` button |

---

## Local Installation & Running

### Prerequisites
- **Node.js 22.5+ or 24+** recommended (uses built-in `node:sqlite`; Node 18/20 falls back automatically to `data/dino_rush.sqlite.json`).

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Full-Stack Production Server (Game + Multiplayer + SQLite Leaderboard)
```bash
npm run build
npm start
```
Open `http://localhost:3000`.

### 3. Run Development Mode (Hot Reload + Backend Proxy)
Run in two terminals:
```bash
# Terminal 1 — Backend API & WebSocket Server (:3000)
npm run server

# Terminal 2 — Vite Dev Server (:5173, proxies /api & /ws to :3000)
npm run dev
```
Open `http://localhost:5173`.

### 4. Run Tests & Typecheck
```bash
npm run typecheck
npm test
```

---

## Deployment Guide

### Option A — Full-Stack Hosting (Recommended: Render, Railway, Fly.io, or VPS)
Hosts both the static frontend (`dist/`) and the Node.js WebSocket + SQLite backend from a single origin:
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- **Port**: Reads `process.env.PORT` (defaults to `3000`)
- **Persistent Storage**: Mount a persistent disk at `./data` so `data/dino_rush.sqlite` survives restarts/redeploys.

### Option B — Static Hosting on GitHub Pages (Solo Mode + Optional External Backend)
This repository includes `.github/workflows/deploy-pages.yml` and uses `base: "./"` in `vite.config.ts` so all built assets in `dist/` resolve properly on GitHub Pages subpaths (`https://<username>.github.io/<repo>/`).

**Honest Static Hosting Limitations**:
- GitHub Pages serves static files only — it **cannot** run Node.js, WebSockets, or SQLite.
- When hosted purely on GitHub Pages without a backend URL, solo gameplay, Evolution, Time Rewind, Echo Ghosts, Daily Challenges, XP/Missions/Achievements, and the **Local Device Top 10** leaderboard all work offline in `localStorage`.
- **Multiplayer rooms** and the **Global Server Leaderboard** require deploying `server.js` separately (e.g., on Render/Railway) and entering its `wss://your-server.example.com/ws` URL in the **Multiplayer** lobby (or building with `VITE_API_URL=https://your-server.example.com`).

---

## Screenshots & Demo Capture Checklist

Add screenshots to `docs/screenshots/` before cutting your public release:
1. `docs/screenshots/main-menu.png` — Main Menu & Telemetry HUD over Cyber Jungle.
2. `docs/screenshots/gameplay-evolution.png` — Active run showing Evolution Stage 3+ & Combo multiplier.
3. `docs/screenshots/time-rewind.png` — Chrono Rewind scanline playback in action.
4. `docs/screenshots/boss-chase.png` — Chrono-Titan Rex Boss Chase & Hyper-Gate Escape.
5. `docs/screenshots/garage-preview.png` — Character Garage with live chassis & trail preview.
6. `docs/screenshots/multiplayer-lobby.png` — Multiplayer room with 6-character join code & Global Leaderboard.
7. `docs/screenshots/demo.gif` — 10–15 second gameplay clip (Jump → Near-Miss Combo → Rewind → Evolution burst).

---

## Future Roadmap

- Spectator mode for private multiplayer rooms.
- Additional boss encounters per biome.
- Custom seeded challenge codes shareable via URL query params.
- Optional cloud account sync (OAuth + PostgreSQL adapter).

---

## License

Released under the [MIT License](./LICENSE).
#   D i n o - R u s h - E v o l u t i o n  
 