import { GAME_CONSTANTS, MATCH_PHASE, MSG } from '../src/shared/protocol.js';
import { createDefaultFacilityMap } from '../src/shared/defaultMap.js';
import { parseRbxlx } from '../src/shared/rbxlxParser.js';
import { GameEngine } from './GameEngine.js';

const SURVIVOR_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#ec4899'];

export class Room {
  constructor(code, hostId) {
    this.code = code;
    this.hostId = hostId;
    this.clients = new Map(); // id -> { id, name, ws, color }
    this.bots = [];
    this.mapData = createDefaultFacilityMap();
    this.engine = new GameEngine(this.mapData, (type, payload) => {
      this.handleEngineEvent(type, payload);
    });
    this.interval = null;
    this.botCounter = 1;
  }

  addClient(id, name, ws) {
    const color = SURVIVOR_COLORS[this.clients.size % SURVIVOR_COLORS.length];
    this.clients.set(id, { id, name: name || `Player_${id.slice(0, 4)}`, ws, color });
    this.broadcastLobby();
  }

  removeClient(id) {
    this.clients.delete(id);
    if (this.hostId === id) {
      const next = this.clients.keys().next();
      this.hostId = next.done ? null : next.value;
    }
    if (this.clients.size === 0) {
      this.stopLoop();
    } else {
      this.broadcastLobby();
    }
  }

  addBot() {
    if (this.clients.size + this.bots.length >= 5) return;
    const id = `bot_${this.botCounter++}`;
    this.bots.push({
      id,
      name: `Bot ${this.bots.length + 1}`,
      isBot: true,
      color: SURVIVOR_COLORS[(this.clients.size + this.bots.length) % SURVIVOR_COLORS.length]
    });
    this.broadcastLobby();
  }

  removeBot() {
    if (this.bots.length > 0) {
      this.bots.pop();
      this.broadcastLobby();
    }
  }

  setCustomMap(xmlString, mapName) {
    this.mapData = parseRbxlx(xmlString, mapName || 'Custom Roblox Map');
    this.engine = new GameEngine(this.mapData, (type, payload) => {
      this.handleEngineEvent(type, payload);
    });
    this.broadcastLobby();
  }

  startMatch(requesterId) {
    if (requesterId !== this.hostId) {
      throw new Error('Only the room host can start the match.');
    }
    const participants = [
      ...Array.from(this.clients.values()).map((c) => ({
        id: c.id,
        name: c.name,
        color: c.color,
        isBot: false
      })),
      ...this.bots
    ];
    if (participants.length < 2) {
      throw new Error('Need at least 2 participants (invite a friend or add an AI Bot).');
    }

    this.engine.startMatch(participants);
    this.broadcast(MSG.MATCH_STARTED, {
      map: this.mapData,
      snapshot: this.engine.getSnapshot()
    });

    this.stopLoop();
    const dt = 1 / GAME_CONSTANTS.TICK_RATE;
    this.interval = setInterval(() => {
      this.engine.step(dt);
      const snap = this.engine.getSnapshot();
      this.broadcast(MSG.STATE_SNAPSHOT, snap);
      if (snap.phase === MATCH_PHASE.ENDED) {
        this.broadcast(MSG.MATCH_ENDED, {
          winner: snap.winner,
          winReason: snap.winReason
        });
        this.stopLoop();
      }
    }, 1000 / GAME_CONSTANTS.TICK_RATE);
  }

  returnToLobby() {
    this.stopLoop();
    this.engine = new GameEngine(this.mapData, (type, payload) => {
      this.handleEngineEvent(type, payload);
    });
    this.broadcastLobby();
  }

  stopLoop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  handleEngineEvent(type, payload) {
    if (type === 'skillcheck') {
      const client = this.clients.get(payload.playerId);
      if (client) {
        this.sendTo(client.ws, MSG.SKILLCHECK_TRIGGER, payload);
      }
    } else if (type === 'sound') {
      this.broadcast(MSG.EVENT_SOUND, payload);
    } else if (type === 'ping') {
      this.broadcast(MSG.EVENT_PING, payload);
    }
  }

  broadcastLobby() {
    this.broadcast(MSG.LOBBY_STATE, {
      code: this.code,
      hostId: this.hostId,
      mapName: this.mapData.name,
      mapStats: {
        blocks: this.mapData.blocks.length,
        computers: this.mapData.computers.length,
        pods: this.mapData.pods.length,
        exits: this.mapData.exits.length
      },
      players: [
        ...Array.from(this.clients.values()).map((c) => ({
          id: c.id,
          name: c.name,
          isBot: false,
          isHost: c.id === this.hostId
        })),
        ...this.bots.map((b) => ({
          id: b.id,
          name: b.name,
          isBot: true,
          isHost: false
        }))
      ]
    });
  }

  sendTo(ws, type, payload) {
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type, payload }));
    }
  }

  broadcast(type, payload) {
    const msg = JSON.stringify({ type, payload });
    for (const c of this.clients.values()) {
      if (c.ws && c.ws.readyState === 1) {
        c.ws.send(msg);
      }
    }
  }
}
