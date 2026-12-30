import { describe, expect, it } from 'vitest';
import { canStandUp, resolvePlayerMovement } from '../src/shared/physics.js';

describe('physics', () => {
  const ventBlocks = [
    { name: 'Floor', x: 0, y: -1, z: 0, sx: 50, sy: 2, sz: 50, ry: 0, canCollide: true },
    // Vent header: bottom at y = 3.3, top at y = 16
    { name: 'VentHeader', x: 0, y: 9.65, z: -5, sx: 6, sy: 12.7, sz: 2, ry: 0, canCollide: true }
  ];

  it('blocks standing player from passing through low vent', () => {
    let player = { x: 0, y: 0, z: -3, vy: 0, grounded: true, crouching: false };
    for (let i = 0; i < 4; i++) {
      const next = resolvePlayerMovement(
        player,
        { moveX: 0, moveZ: -1, speed: 16, jump: false },
        ventBlocks,
        0.05
      );
      player = { ...player, ...next };
    }
    // Should be pushed back out of the vent header (z > -4)
    expect(player.z).toBeGreaterThan(-4);
  });

  it('allows crouching player to pass under vent header and prevents standing up inside', () => {
    const player = { x: 0, y: 0, z: -3, vy: 0, grounded: true, crouching: true };
    const next = resolvePlayerMovement(
      player,
      { moveX: 0, moveZ: -1, speed: 10, jump: false },
      ventBlocks,
      0.25
    );
    expect(next.z).toBeLessThan(-4.5);
    expect(canStandUp({ x: 0, y: 0, z: -5 }, ventBlocks)).toBe(false);
    expect(canStandUp({ x: 0, y: 0, z: -12 }, ventBlocks)).toBe(true);
  });
});
