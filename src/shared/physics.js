import { GAME_CONSTANTS } from './protocol.js';

/**
 * Axis-aligned bounding box check with optional rotation support approximated
 * for axis-aligned or yaw-rotated blocks. For rotated blocks we transform the
 * player circle/box into block-local space.
 */
export function resolvePlayerMovement(player, input, blocks, dt) {
  const height = player.crouching
    ? GAME_CONSTANTS.PLAYER_HEIGHT_CROUCH
    : GAME_CONSTANTS.PLAYER_HEIGHT_STAND;
  const radius = GAME_CONSTANTS.PLAYER_RADIUS;

  // Apply horizontal movement
  let vx = input.moveX * input.speed;
  let vz = input.moveZ * input.speed;

  // Apply gravity & jump
  let vy = player.vy || 0;
  if (input.jump && player.grounded && !player.crouching) {
    vy = GAME_CONSTANTS.JUMP_VELOCITY;
    player.grounded = false;
  }
  vy -= GAME_CONSTANTS.GRAVITY * dt;

  let nx = player.x + vx * dt;
  let ny = player.y + vy * dt;
  let nz = player.z + vz * dt;
  let grounded = false;

  // Floor safety net
  if (ny < 0) {
    ny = 0;
    vy = 0;
    grounded = true;
  }

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.canCollide === false) continue;

    // Transform player pos to block local space if block has yaw rotation
    const yaw = b.ry || 0;
    const cos = Math.cos(-yaw);
    const sin = Math.sin(-yaw);
    const dx = nx - b.x;
    const dz = nz - b.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;

    const hx = b.sx * 0.5 + radius;
    const hy = b.sy * 0.5;
    const hz = b.sz * 0.5 + radius;

    const blockMinY = b.y - hy;
    const blockMaxY = b.y + hy;
    const playerMinY = ny;
    const playerMaxY = ny + height;

    // Check Y overlap
    if (playerMaxY <= blockMinY + 0.05 || playerMinY >= blockMaxY - 0.05) {
      continue;
    }

    // Check X/Z overlap in local space
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
      // Determine minimum penetration axis
      const penX = hx - Math.abs(lx);
      const penZ = hz - Math.abs(lz);
      const penDown = blockMaxY - playerMinY; // landing on top
      const penUp = playerMaxY - blockMinY;   // hitting head

      // Prioritize vertical landing/ceiling if overlap is smaller or falling onto top
      if (penDown <= penX && penDown <= penZ && penDown < 1.6 && vy <= 0) {
        ny = blockMaxY;
        vy = 0;
        grounded = true;
      } else if (penUp <= penX && penUp <= penZ && penUp < 1.6 && vy > 0) {
        ny = blockMinY - height;
        vy = 0;
      } else if (penX < penZ) {
        const pushX = lx > 0 ? penX : -penX;
        const wCos = Math.cos(yaw);
        const wSin = Math.sin(yaw);
        nx += pushX * wCos;
        nz += pushX * wSin;
      } else {
        const pushZ = lz > 0 ? penZ : -penZ;
        const wCos = Math.cos(yaw);
        const wSin = Math.sin(yaw);
        nx += -pushZ * wSin;
        nz += pushZ * wCos;
      }
    }
  }

  // Also check if standing on top of any block (even when vy == 0)
  if (!grounded && vy <= 0) {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.canCollide === false) continue;
      const yaw = b.ry || 0;
      const cos = Math.cos(-yaw);
      const sin = Math.sin(-yaw);
      const dx = nx - b.x;
      const dz = nz - b.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const blockMaxY = b.y + b.sy * 0.5;
      if (
        Math.abs(lx) < b.sx * 0.5 + radius * 0.8 &&
        Math.abs(lz) < b.sz * 0.5 + radius * 0.8 &&
        Math.abs(ny - blockMaxY) < 0.15
      ) {
        ny = blockMaxY;
        vy = 0;
        grounded = true;
        break;
      }
    }
  }

  return { x: nx, y: ny, z: nz, vy, grounded };
}

export function distance3D(a, b) {
  const dx = a.x - b.x;
  const dy = (a.y || 0) - (b.y || 0);
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function distance2D(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

/**
 * Checks whether player can stand up without hitting a ceiling (e.g. inside a vent).
 */
export function canStandUp(player, blocks) {
  const radius = GAME_CONSTANTS.PLAYER_RADIUS * 0.9;
  const standMaxY = player.y + GAME_CONSTANTS.PLAYER_HEIGHT_STAND;
  const crouchMaxY = player.y + GAME_CONSTANTS.PLAYER_HEIGHT_CROUCH;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.canCollide === false) continue;
    const blockMinY = b.y - b.sy * 0.5;
    const blockMaxY = b.y + b.sy * 0.5;
    if (standMaxY > blockMinY + 0.05 && crouchMaxY < blockMaxY) {
      const yaw = b.ry || 0;
      const cos = Math.cos(-yaw);
      const sin = Math.sin(-yaw);
      const dx = player.x - b.x;
      const dz = player.z - b.z;
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < b.sx * 0.5 + radius && Math.abs(lz) < b.sz * 0.5 + radius) {
        return false;
      }
    }
  }
  return true;
}
