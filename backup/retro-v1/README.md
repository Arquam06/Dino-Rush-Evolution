# DINO RUSH — Retro Runner

A retro-styled endless runner built with HTML5 Canvas and vanilla JavaScript. The core game runs locally and offline. An optional Node.js WebSocket relay enables a lightweight online ghost-race view.

## Features

- Retro pixel-arcade visual theme
- Four selectable dinosaur characters (cosmetic skins)
- Four rotating environments: Dustland, Neon City, Frost Peak and Jungle Ruins
- Random cactus and flying-bird obstacles
- Three collectible power-ups:
  - Shield: blocks one collision
  - Magnet: pulls nearby power-ups toward the player
  - Double score: doubles score gain temporarily
- Local top-10 leaderboard saved in browser storage
- Missions and achievements with local progress
- Score, best score, speed/world HUD
- Synthesized sound effects with Web Audio API
- Keyboard and mobile touch controls
- Pause, restart, and pause-on-tab-hide
- Optional online ghost-race relay (Node.js + WebSocket)

## Run the game

Open `index.html` in a modern browser. No build process is required for solo play. The game works without an internet connection.

## Controls

- `Space` / `Arrow Up`: jump
- `Arrow Down`: duck
- `P`: pause/resume
- `R`: restart
- Mobile: tap the playfield to jump; press and hold the lower part to duck

## Online race relay (optional)

The online feature is a lightweight WebSocket relay. It broadcasts player position/name/score so connected players can see each other's runner as a ghost. It is **not** a competitive authoritative server, global leaderboard, anti-cheat system, or matchmaking service.

1. Install Node.js 18+.
2. In this folder, run:

   ```bash
   npm install
   npm start
   ```

3. The relay listens on `ws://localhost:3000`.
4. Open the game in two browser windows/devices on the same machine/network.
5. Click **Online** and enter `ws://localhost:3000` (for another device, use the host machine's LAN address, e.g. `ws://192.168.x.x:3000`).

For public deployment, deploy `server.js` to a Node.js host that supports persistent WebSocket connections and use its `wss://` URL in the game. The static `index.html` can be hosted separately (for example, GitHub Pages). Configure your hosting provider's port and TLS settings as required.

## GitHub Pages

For solo play, upload `index.html` to a repository and enable GitHub Pages from the repository's Settings → Pages. The online relay must be deployed separately; GitHub Pages cannot host the Node.js WebSocket server.

## Project structure

```text
dino-rush/
├── index.html
├── server.js
├── package.json
├── .gitignore
└── README.md
```

## Tech stack

HTML5 Canvas · CSS3 · Vanilla JavaScript · Web Audio API · localStorage · Node.js · ws

## Customization

Main gameplay tuning values are grouped in the `C` object near the top of the script in `index.html`. Character colors are in the `dinos` array, environments in `worlds`, and mission definitions in `missionDefs`.

## Privacy and data

Solo scores, player name, selected character, mission progress, and achievements are stored in the current browser's `localStorage`. They are not automatically uploaded to a central leaderboard. The optional relay shares only transient player state with connected clients; it does not persist scores.
