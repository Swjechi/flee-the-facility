import { GAME_CONSTANTS, PLAYER_STATUS, ROLES } from '../src/shared/protocol.js';
import { distance2D } from '../src/shared/physics.js';

/**
 * Simple AI Bot controller for solo play & testing.
 * Generates inputs & actions identical to human players.
 */
export function computeBotInput(bot, engine, dt) {
  const players = Array.from(engine.players.values());
  const input = {
    moveX: 0,
    moveZ: 0,
    yaw: bot.yaw || 0,
    jump: false,
    crouch: false,
    interact: false
  };

  if (bot.role === ROLES.BEAST) {
    return computeBeastBot(bot, players, engine, input);
  }
  return computeSurvivorBot(bot, players, engine, input);
}

function moveToward(bot, target, input) {
  const dx = target.x - bot.x;
  const dz = target.z - bot.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len > 0.5) {
    input.moveX = dx / len;
    input.moveZ = dz / len;
    input.yaw = Math.atan2(-input.moveX, -input.moveZ);
  }
  return len;
}

function computeBeastBot(bot, players, engine, input) {
  // 1. If carrying a survivor, walk to nearest empty Freeze Pod
  if (bot.carryingId) {
    const emptyPod = engine.pods.find((p) => !p.occupantId);
    if (emptyPod) {
      const dist = moveToward(bot, emptyPod, input);
      if (dist < GAME_CONSTANTS.INTERACT_RANGE * 0.85) {
        input.interact = true;
      }
      return { input, attack: false, ability: false };
    }
  }

  // 2. If there's a downed survivor nearby, pick them up
  const downed = players.find((p) => p.role === ROLES.SURVIVOR && p.status === PLAYER_STATUS.DOWNED);
  if (downed) {
    const dist = moveToward(bot, downed, input);
    if (dist < GAME_CONSTANTS.INTERACT_RANGE * 0.85) {
      input.interact = true;
    }
    return { input, attack: false, ability: false };
  }

  // 3. Chase nearest healthy survivor
  const targets = players.filter(
    (p) => p.role === ROLES.SURVIVOR && p.status === PLAYER_STATUS.HEALTHY
  );
  if (targets.length === 0) return { input, attack: false, ability: false };

  targets.sort((a, b) => distance2D(bot, a) - distance2D(bot, b));
  const target = targets[0];
  const dist = moveToward(bot, target, input);

  const attack = dist <= GAME_CONSTANTS.BEAST_HIT_RANGE * 0.9;
  const ability = dist > 18 && bot.runnerCooldown <= 0;
  return { input, attack, ability };
}

function computeSurvivorBot(bot, players, engine, input) {
  if (bot.status !== PLAYER_STATUS.HEALTHY) {
    return { input, skillCheck: false };
  }

  const beast = players.find((p) => p.role === ROLES.BEAST);
  const beastDist = beast ? distance2D(bot, beast) : 999;

  // 1. Flee if Beast is close
  if (beast && beastDist < 22) {
    const dx = bot.x - beast.x;
    const dz = bot.z - beast.z;
    const len = Math.sqrt(dx * dx + dz * dz) || 1;
    input.moveX = dx / len;
    input.moveZ = dz / len;
    input.yaw = Math.atan2(-input.moveX, -input.moveZ);
    return { input, skillCheck: false };
  }

  // 2. Rescue frozen teammate if Beast isn't right next to them
  const frozen = players.find((p) => p.status === PLAYER_STATUS.FROZEN);
  if (frozen) {
    const pod = engine.pods.find((p) => p.occupantId === frozen.id);
    if (pod && (!beast || distance2D(pod, beast) > 15)) {
      const dist = moveToward(bot, pod, input);
      if (dist < GAME_CONSTANTS.INTERACT_RANGE * 0.85) {
        input.interact = true;
      }
      return { input, skillCheck: false };
    }
  }

  // 3. If exits are powered, go open and escape
  if (engine.exitsPowered) {
    const exit = engine.exits[0];
    if (exit) {
      if (exit.opened) {
        // Walk into exit zone
        moveToward(bot, exit, input);
      } else {
        const dist = moveToward(bot, exit, input);
        if (dist < GAME_CONSTANTS.INTERACT_RANGE * 0.85) {
          input.interact = true;
        }
      }
      return { input, skillCheck: false };
    }
  }

  // 4. Otherwise hack nearest unhacked computer
  const unhacked = engine.computers.filter((c) => !c.hacked);
  if (unhacked.length > 0) {
    unhacked.sort((a, b) => distance2D(bot, a) - distance2D(bot, b));
    const pc = unhacked[0];
    const dist = moveToward(bot, pc, input);
    if (dist < GAME_CONSTANTS.INTERACT_RANGE * 0.85) {
      input.interact = true;
    }
  }

  return { input, skillCheck: true };
}
