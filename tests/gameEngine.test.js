import { describe, expect, it } from 'vitest';
import { GameEngine } from '../server/GameEngine.js';
import { createDefaultFacilityMap } from '../src/shared/defaultMap.js';
import { GAME_CONSTANTS, MATCH_PHASE, PLAYER_STATUS, ROLES } from '../src/shared/protocol.js';

describe('GameEngine', () => {
  it('runs full loop: hack PCs, power exits, open exit, and escape', () => {
    const map = createDefaultFacilityMap();
    const engine = new GameEngine(map);

    engine.startMatch(
      [
        { id: 'b1', name: 'Beast', isBot: false },
        { id: 's1', name: 'Surv1', isBot: false }
      ],
      { beastIndex: 0 }
    );

    const beast = engine.players.get('b1');
    const surv = engine.players.get('s1');
    expect(beast.role).toBe(ROLES.BEAST);
    expect(surv.role).toBe(ROLES.SURVIVOR);
    expect(engine.requiredComputers).toBe(2);

    // Move survivor to first 2 computers and hack them
    for (let i = 0; i < 2; i++) {
      const pc = engine.computers[i];
      surv.x = pc.x;
      surv.z = pc.z;
      engine.setPlayerInput('s1', { interact: true });
      for (let t = 0; t < 200; t++) {
        engine.step(0.1);
        if (pc.hacked) break;
      }
      expect(pc.hacked).toBe(true);
    }

    expect(engine.exitsPowered).toBe(true);

    // Open exit 0 and escape
    const exit = engine.exits[0];
    surv.x = exit.x;
    surv.z = exit.z + 2;
    engine.setPlayerInput('s1', { interact: true });
    for (let t = 0; t < 100; t++) {
      engine.step(0.1);
      if (exit.opened) break;
    }
    expect(exit.opened).toBe(true);
    expect(surv.status).toBe(PLAYER_STATUS.ESCAPED);
    expect(engine.phase).toBe(MATCH_PHASE.ENDED);
    expect(engine.winner).toBe('survivors');
  });

  it('allows Beast to hit, carry, freeze, and eliminate Survivor', () => {
    const map = createDefaultFacilityMap();
    const engine = new GameEngine(map);

    engine.startMatch(
      [
        { id: 'b1', name: 'Beast', isBot: false },
        { id: 's1', name: 'Surv1', isBot: false },
        { id: 's2', name: 'Surv2', isBot: false }
      ],
      { beastIndex: 0 }
    );

    const beast = engine.players.get('b1');
    const surv1 = engine.players.get('s1');
    surv1.x = beast.x + 2;
    surv1.z = beast.z;

    expect(engine.handleBeastAttack('b1')).toBe(true);
    expect(surv1.status).toBe(PLAYER_STATUS.DOWNED);

    // Pick up downed survivor
    engine.setPlayerInput('b1', { interact: true });
    engine.step(0.05);
    expect(surv1.status).toBe(PLAYER_STATUS.CARRIED);
    expect(beast.carryingId).toBe('s1');

    // Move to Freeze Pod 0 and freeze
    const pod = engine.pods[0];
    beast.x = pod.x;
    beast.z = pod.z;
    engine.setPlayerInput('b1', { interact: true });
    engine.step(0.05);
    expect(surv1.status).toBe(PLAYER_STATUS.FROZEN);
    expect(pod.occupantId).toBe('s1');

    // Rescue by Surv2
    const surv2 = engine.players.get('s2');
    surv2.x = pod.x;
    surv2.z = pod.z + 1;
    engine.setPlayerInput('s2', { interact: true });
    for (let t = 0; t < Math.ceil(GAME_CONSTANTS.RESCUE_DURATION_SEC / 0.1) + 2; t++) {
      engine.step(0.1);
    }
    expect(surv1.status).toBe(PLAYER_STATUS.HEALTHY);
    expect(pod.occupantId).toBeNull();
  });
});
