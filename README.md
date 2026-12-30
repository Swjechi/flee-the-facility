# Flee the Facility — Desktop Multiplayer

A standalone desktop multiplayer game inspired by Roblox's *Flee the Facility*, built with **Electron**, **Three.js**, and **Node.js WebSockets**.

## Features
- **Asymmetrical Multiplayer (1 Beast vs 1–4 Survivors)** with 4-character room codes.
- **Roblox-Style R6 3D Graphics**: Blocky R6 characters with walk/crouch/carry/swing animations, industrial Facility map, fog, dynamic shadows, and glowing props.
- **Core Gameplay**:
  - **Survivors**: Hack Computers with interactive Skill Checks (`Space`), Crouch (`C`/`Ctrl`) to crawl through low vents, rescue frozen teammates from Freeze Pods, and open Exit Gates.
  - **Beast**: Hammer swing (`LMB` / `F`), pick up & freeze downed Survivors in Pods (`E`), and **Runner** speed burst (`Q` / `Shift`).
- **AI Bots**: Add Survivor or Beast bots in the lobby to play solo or test.
- **Roblox Studio Map Import (`.rbxlx`)**: Export any Roblox Studio map via **File → Save to File As... → Roblox XML Place File (`*.rbxlx`)** and import it directly in the lobby!
  - Name parts/models with prefixes `Computer`, `FreezePod`, `ExitDoor`, `Spawn_Beast`, `Spawn_Survivor`, and `Vent` for automatic interactive placement.
- **Procedural Web Audio**: Proximity heartbeat, hammer swing/hit, PC chimes, skill check alerts, and exit sirens.

## Quick Start
```bash
npm install
npm run dev       # Starts WebSocket server (port 8080) + Vite client (port 5173)
```

To launch the Electron desktop app:
```bash
npm run build:client
npm run electron
```

To run automated tests:
```bash
npm test
```
