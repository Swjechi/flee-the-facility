import { WebSocketServer } from 'ws';
import crypto from 'crypto';
import { MSG } from '../src/shared/protocol.js';
import { Room } from './Room.js';

export function createGameServer(port = 8080, onError = null) {
  const wss = new WebSocketServer({ port });
  const rooms = new Map();

  wss.on('error', (err) => {
    if (onError) {
      onError(err);
    } else {
      console.error('[FTF Server] WebSocket error:', err.message);
    }
  });

  function generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return rooms.has(code) ? generateCode() : code;
  }

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    let currentRoom = null;

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const { type, payload = {} } = msg;

      try {
        switch (type) {
          case MSG.CREATE_ROOM: {
            if (currentRoom) currentRoom.removeClient(clientId);
            const code = generateCode();
            const room = new Room(code, clientId);
            rooms.set(code, room);
            currentRoom = room;
            ws.send(JSON.stringify({ type: MSG.ROOM_JOINED, payload: { clientId, code } }));
            room.addClient(clientId, payload.name, ws);
            break;
          }
          case MSG.JOIN_ROOM: {
            const code = String(payload.code || '').toUpperCase().trim();
            const room = rooms.get(code);
            if (!room) {
              ws.send(JSON.stringify({ type: MSG.ERROR, payload: { message: `Room "${code}" not found.` } }));
              return;
            }
            if (currentRoom) currentRoom.removeClient(clientId);
            currentRoom = room;
            ws.send(JSON.stringify({ type: MSG.ROOM_JOINED, payload: { clientId, code } }));
            room.addClient(clientId, payload.name, ws);
            break;
          }
          case MSG.LEAVE_ROOM: {
            if (currentRoom) {
              currentRoom.removeClient(clientId);
              if (currentRoom.clients.size === 0) rooms.delete(currentRoom.code);
              currentRoom = null;
            }
            break;
          }
          case MSG.ADD_BOT:
            if (currentRoom && currentRoom.hostId === clientId) currentRoom.addBot();
            break;
          case MSG.REMOVE_BOT:
            if (currentRoom && currentRoom.hostId === clientId) currentRoom.removeBot();
            break;
          case MSG.UPLOAD_MAP:
            if (currentRoom && currentRoom.hostId === clientId) {
              currentRoom.setCustomMap(payload.xml, payload.name);
            }
            break;
          case MSG.START_MATCH:
            if (currentRoom) currentRoom.startMatch(clientId);
            break;
          case MSG.RETURN_LOBBY:
            if (currentRoom && currentRoom.hostId === clientId) currentRoom.returnToLobby();
            break;
          case MSG.INPUT_STATE:
            if (currentRoom) currentRoom.engine.setPlayerInput(clientId, payload);
            break;
          case MSG.BEAST_ATTACK:
            if (currentRoom) currentRoom.engine.handleBeastAttack(clientId);
            break;
          case MSG.BEAST_ABILITY:
            if (currentRoom) currentRoom.engine.handleBeastAbility(clientId);
            break;
          case MSG.SKILLCHECK_RESULT:
            if (currentRoom) currentRoom.engine.handleSkillCheckResult(clientId, !!payload.success);
            break;
        }
      } catch (err) {
        ws.send(JSON.stringify({ type: MSG.ERROR, payload: { message: err.message } }));
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        currentRoom.removeClient(clientId);
        if (currentRoom.clients.size === 0) {
          rooms.delete(currentRoom.code);
        }
      }
    });
  });

  return {
    wss,
    rooms,
    close: () =>
      new Promise((resolve) => {
        for (const r of rooms.values()) r.stopLoop();
        wss.close(() => resolve());
      })
  };
}

// Run standalone if invoked directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 8080);
  createGameServer(port);
  console.log(`[FTF Server] WebSocket server listening on ws://0.0.0.0:${port}`);
}
