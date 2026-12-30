import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createGameServer } from '../server/index.js';
import { MSG } from '../src/shared/protocol.js';

function waitForMsg(ws, type) {
  return new Promise((resolve) => {
    const handler = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === type) {
        ws.off('message', handler);
        resolve(msg.payload);
      }
    };
    ws.on('message', handler);
  });
}

describe('Multiplayer WebSocket Server', () => {
  it('creates room, joins second player, and starts match', async () => {
    const port = 18080 + Math.floor(Math.random() * 1000);
    const server = createGameServer(port);

    const c1 = new WebSocket(`ws://localhost:${port}`);
    await new Promise((r) => c1.on('open', r));

    const joined1Promise = waitForMsg(c1, MSG.ROOM_JOINED);
    c1.send(JSON.stringify({ type: MSG.CREATE_ROOM, payload: { name: 'HostPlayer' } }));
    const joined1 = await joined1Promise;
    expect(joined1.code).toHaveLength(4);

    const c2 = new WebSocket(`ws://localhost:${port}`);
    await new Promise((r) => c2.on('open', r));
    const lobbyPromise = waitForMsg(c2, MSG.LOBBY_STATE);
    c2.send(JSON.stringify({ type: MSG.JOIN_ROOM, payload: { code: joined1.code, name: 'GuestPlayer' } }));
    const lobby = await lobbyPromise;
    expect(lobby.players).toHaveLength(2);

    const matchPromise = waitForMsg(c2, MSG.MATCH_STARTED);
    c1.send(JSON.stringify({ type: MSG.START_MATCH }));
    const match = await matchPromise;
    expect(match.snapshot.players).toHaveLength(2);

    c1.close();
    c2.close();
    await server.close();
  });
});
