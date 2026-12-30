import { GAME_CONSTANTS, MATCH_PHASE, PLAYER_STATUS, ROLES } from '../src/shared/protocol.js';
import { canStandUp, distance2D, resolvePlayerMovement } from '../src/shared/physics.js';
import { computeBotInput } from './BotController.js';

export class GameEngine {
  constructor(mapData, onEvent = () => {}) {
    this.map = mapData;
    this.onEvent = onEvent;
    this.phase = MATCH_PHASE.LOBBY;
    this.players = new Map();
    this.computers = [];
    this.pods = [];
    this.exits = [];
    this.computersHacked = 0;
    this.requiredComputers = 3;
    this.exitsPowered = false;
    this.timeRemaining = GAME_CONSTANTS.ROUND_DURATION_SEC;
    this.winner = null; // 'survivors' | 'beast'
    this.winReason = '';
  }

  startMatch(participants, options = {}) {
    if (participants.length < 2) {
      throw new Error('At least 2 players (or 1 player + 1 bot) are required to start.');
    }

    this.phase = MATCH_PHASE.PLAYING;
    this.players.clear();
    this.timeRemaining = GAME_CONSTANTS.ROUND_DURATION_SEC;
    this.winner = null;
    this.winReason = '';
    this.computersHacked = 0;
    this.exitsPowered = false;

    // Pick Beast
    const beastIdx =
      options.beastIndex !== undefined
        ? options.beastIndex
        : Math.floor(Math.random() * participants.length);

    let survSpawnIdx = 0;
    const survSpawns = this.map.spawns.survivors;
    const beastSpawn = this.map.spawns.beast[0] || { x: 0, y: 0.5, z: 0 };

    participants.forEach((p, idx) => {
      const isBeast = idx === beastIdx;
      const spawn = isBeast
        ? beastSpawn
        : survSpawns[survSpawnIdx++ % survSpawns.length];

      this.players.set(p.id, {
        id: p.id,
        name: p.name,
        isBot: !!p.isBot,
        color: p.color || (isBeast ? '#b91c1c' : '#3b82f6'),
        role: isBeast ? ROLES.BEAST : ROLES.SURVIVOR,
        status: PLAYER_STATUS.HEALTHY,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        vy: 0,
        yaw: 0,
        grounded: true,
        crouching: false,
        freezeHealth: 100,
        carryingId: null,
        swingCooldown: 0,
        swingAnimTimer: 0,
        runnerTimer: 0,
        runnerCooldown: 0,
        skillCheckTimer: 4 + Math.random() * 4,
        activeSkillCheck: null,
        input: { moveX: 0, moveZ: 0, yaw: 0, jump: false, crouch: false, interact: false }
      });
    });

    const survivorCount = participants.length - 1;
    this.requiredComputers = Math.min(
      this.map.computers.length,
      Math.max(2, survivorCount + 1)
    );

    this.computers = this.map.computers.map((c) => ({
      ...c,
      progress: 0,
      hacked: false,
      hackerId: null
    }));

    this.pods = this.map.pods.map((p) => ({
      ...p,
      occupantId: null,
      rescueProgress: 0
    }));

    this.exits = this.map.exits.map((e) => ({
      ...e,
      progress: 0,
      opened: false
    }));
  }

  setPlayerInput(playerId, input) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.input = {
      moveX: Number(input.moveX) || 0,
      moveZ: Number(input.moveZ) || 0,
      yaw: Number(input.yaw) || 0,
      jump: !!input.jump,
      crouch: !!input.crouch,
      interact: !!input.interact
    };
  }

  handleBeastAttack(beastId) {
    if (this.phase !== MATCH_PHASE.PLAYING) return false;
    const beast = this.players.get(beastId);
    if (!beast || beast.role !== ROLES.BEAST) return false;
    if (beast.swingCooldown > 0 || beast.carryingId) return false;

    beast.swingCooldown = GAME_CONSTANTS.BEAST_SWING_COOLDOWN_SEC;
    beast.swingAnimTimer = 0.35;
    this.onEvent('sound', { type: 'hammer_swing', x: beast.x, y: beast.y, z: beast.z });

    // Check hit against healthy survivors in range
    for (const target of this.players.values()) {
      if (target.role !== ROLES.SURVIVOR || target.status !== PLAYER_STATUS.HEALTHY) {
        continue;
      }
      if (distance2D(beast, target) <= GAME_CONSTANTS.BEAST_HIT_RANGE) {
        target.status = PLAYER_STATUS.DOWNED;
        target.crouching = false;
        target.activeSkillCheck = null;
        this.onEvent('sound', { type: 'hammer_hit', x: target.x, y: target.y, z: target.z });
        return true;
      }
    }
    return false;
  }

  handleBeastAbility(beastId) {
    if (this.phase !== MATCH_PHASE.PLAYING) return false;
    const beast = this.players.get(beastId);
    if (!beast || beast.role !== ROLES.BEAST) return false;
    if (beast.runnerCooldown > 0 || beast.carryingId) return false;

    beast.runnerTimer = GAME_CONSTANTS.BEAST_RUNNER_DURATION_SEC;
    beast.runnerCooldown = GAME_CONSTANTS.BEAST_RUNNER_COOLDOWN_SEC;
    this.onEvent('sound', { type: 'runner_activate', x: beast.x, y: beast.y, z: beast.z });
    return true;
  }

  handleSkillCheckResult(playerId, success) {
    const p = this.players.get(playerId);
    if (!p || !p.activeSkillCheck) return;
    const pc = this.computers.find((c) => c.id === p.activeSkillCheck.pcId);
    p.activeSkillCheck = null;
    if (!pc || pc.hacked) return;

    if (success) {
      pc.progress = Math.min(1, pc.progress + GAME_CONSTANTS.SKILLCHECK_BONUS);
      this.onEvent('sound', { type: 'skillcheck_ok', playerId, x: pc.x, y: pc.y, z: pc.z });
    } else {
      pc.progress = Math.max(0, pc.progress - GAME_CONSTANTS.SKILLCHECK_FAIL_REGRESS);
      this.onEvent('sound', { type: 'skillcheck_fail', x: pc.x, y: pc.y, z: pc.z });
      this.onEvent('ping', {
        x: pc.x,
        y: pc.y + 4,
        z: pc.z,
        label: 'PC FAIL!',
        duration: 4.0
      });
    }
  }

  step(dt) {
    if (this.phase !== MATCH_PHASE.PLAYING) return;

    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    // Clear per-tick pc hacker markers
    for (const pc of this.computers) pc.hackerId = null;

    // 1. Update Bots & Player Physics
    for (const p of this.players.values()) {
      if (p.isBot) {
        const botCmd = computeBotInput(p, this, dt);
        p.input = botCmd.input;
        if (p.role === ROLES.BEAST) {
          if (botCmd.attack) this.handleBeastAttack(p.id);
          if (botCmd.ability) this.handleBeastAbility(p.id);
        } else if (p.activeSkillCheck && botCmd.skillCheck) {
          this.handleSkillCheckResult(p.id, Math.random() < 0.8);
        }
      }

      // Cooldowns
      if (p.swingCooldown > 0) p.swingCooldown = Math.max(0, p.swingCooldown - dt);
      if (p.swingAnimTimer > 0) p.swingAnimTimer = Math.max(0, p.swingAnimTimer - dt);
      if (p.runnerTimer > 0) p.runnerTimer = Math.max(0, p.runnerTimer - dt);
      if (p.runnerCooldown > 0) p.runnerCooldown = Math.max(0, p.runnerCooldown - dt);

      // Carried / Frozen / Escaped / Dead players don't move independently
      if (
        p.status === PLAYER_STATUS.CARRIED ||
        p.status === PLAYER_STATUS.FROZEN ||
        p.status === PLAYER_STATUS.ESCAPED ||
        p.status === PLAYER_STATUS.DEAD
      ) {
        continue;
      }

      // Crouch logic (only healthy survivors can crouch)
      if (p.role === ROLES.SURVIVOR && p.status === PLAYER_STATUS.HEALTHY) {
        if (p.input.crouch) {
          p.crouching = true;
        } else if (p.crouching && canStandUp(p, this.map.blocks)) {
          p.crouching = false;
        }
      } else {
        p.crouching = false;
      }

      // Compute speed
      let speed = GAME_CONSTANTS.SURVIVOR_SPEED;
      if (p.role === ROLES.BEAST) {
        if (p.carryingId) speed = GAME_CONSTANTS.BEAST_CARRY_SPEED;
        else if (p.runnerTimer > 0) speed = GAME_CONSTANTS.BEAST_RUNNER_SPEED;
        else speed = GAME_CONSTANTS.BEAST_SPEED;
      } else if (p.status === PLAYER_STATUS.DOWNED) {
        speed = GAME_CONSTANTS.SURVIVOR_DOWNED_SPEED;
      } else if (p.crouching) {
        speed = GAME_CONSTANTS.SURVIVOR_CROUCH_SPEED;
      }

      // Normalize move vector
      let mx = p.input.moveX;
      let mz = p.input.moveZ;
      const len = Math.sqrt(mx * mx + mz * mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }

      const next = resolvePlayerMovement(
        p,
        { moveX: mx, moveZ: mz, speed, jump: p.input.jump && p.status === PLAYER_STATUS.HEALTHY },
        this.map.blocks,
        dt
      );
      p.x = next.x;
      p.y = next.y;
      p.z = next.z;
      p.vy = next.vy;
      p.grounded = next.grounded;
      p.yaw = p.input.yaw;

      // Sync carried survivor position
      if (p.role === ROLES.BEAST && p.carryingId) {
        const carried = this.players.get(p.carryingId);
        if (carried && carried.status === PLAYER_STATUS.CARRIED) {
          carried.x = p.x;
          carried.y = p.y + 3.2;
          carried.z = p.z;
        } else {
          p.carryingId = null;
        }
      }
    }

    // 2. Interactions
    for (const p of this.players.values()) {
      if (p.role === ROLES.BEAST) {
        this.processBeastInteract(p);
      } else if (p.status === PLAYER_STATUS.HEALTHY) {
        this.processSurvivorInteract(p, dt);
        this.checkExitEscape(p);
      }
    }

    // 3. Frozen Survivor Health Drain
    for (const pod of this.pods) {
      if (!pod.occupantId) {
        pod.rescueProgress = 0;
        continue;
      }
      const occupant = this.players.get(pod.occupantId);
      if (!occupant || occupant.status !== PLAYER_STATUS.FROZEN) {
        pod.occupantId = null;
        pod.rescueProgress = 0;
        continue;
      }
      occupant.freezeHealth = Math.max(
        0,
        occupant.freezeHealth - GAME_CONSTANTS.FREEZE_DRAIN_PER_SEC * dt
      );
      if (occupant.freezeHealth <= 0) {
        occupant.status = PLAYER_STATUS.DEAD;
        pod.occupantId = null;
        pod.rescueProgress = 0;
        this.onEvent('sound', { type: 'player_eliminated', x: pod.x, y: pod.y, z: pod.z });
      }
    }

    // 4. Win / Loss Check
    this.checkWinConditions();
  }

  processBeastInteract(beast) {
    if (!beast.input.interact) return;

    // If carrying, place in nearby empty Freeze Pod
    if (beast.carryingId) {
      const pod = this.pods.find(
        (pd) => !pd.occupantId && distance2D(beast, pd) <= GAME_CONSTANTS.INTERACT_RANGE
      );
      if (pod) {
        const victim = this.players.get(beast.carryingId);
        if (victim) {
          victim.status = PLAYER_STATUS.FROZEN;
          victim.x = pod.x;
          victim.y = pod.y + 1.0;
          victim.z = pod.z;
          pod.occupantId = victim.id;
          pod.rescueProgress = 0;
          this.onEvent('sound', { type: 'pod_freeze', x: pod.x, y: pod.y, z: pod.z });
          this.onEvent('ping', {
            x: pod.x,
            y: pod.y + 5,
            z: pod.z,
            label: 'CAPTURED!',
            duration: 3.5
          });
        }
        beast.carryingId = null;
        beast.input.interact = false; // consume single press
      }
      return;
    }

    // Otherwise pick up nearby downed survivor
    for (const target of this.players.values()) {
      if (
        target.role === ROLES.SURVIVOR &&
        target.status === PLAYER_STATUS.DOWNED &&
        distance2D(beast, target) <= GAME_CONSTANTS.INTERACT_RANGE
      ) {
        target.status = PLAYER_STATUS.CARRIED;
        beast.carryingId = target.id;
        beast.input.interact = false;
        break;
      }
    }
  }

  processSurvivorInteract(p, dt) {
    if (!p.input.interact) {
      p.activeSkillCheck = null;
      return;
    }

    // 1. Rescue frozen teammate from Pod
    const occupiedPod = this.pods.find(
      (pd) => pd.occupantId && distance2D(p, pd) <= GAME_CONSTANTS.INTERACT_RANGE
    );
    if (occupiedPod) {
      occupiedPod.rescueProgress += dt / GAME_CONSTANTS.RESCUE_DURATION_SEC;
      if (occupiedPod.rescueProgress >= 1) {
        const rescued = this.players.get(occupiedPod.occupantId);
        if (rescued) {
          rescued.status = PLAYER_STATUS.HEALTHY;
          rescued.y = occupiedPod.y + 0.5;
        }
        occupiedPod.occupantId = null;
        occupiedPod.rescueProgress = 0;
        this.onEvent('sound', { type: 'pod_rescue', x: occupiedPod.x, y: occupiedPod.y, z: occupiedPod.z });
      }
      return;
    }

    // 2. Open powered Exit Door
    if (this.exitsPowered) {
      const exit = this.exits.find(
        (ex) => !ex.opened && distance2D(p, ex) <= GAME_CONSTANTS.INTERACT_RANGE
      );
      if (exit) {
        exit.progress += dt / GAME_CONSTANTS.EXIT_OPEN_DURATION_SEC;
        if (exit.progress >= 1) {
          exit.progress = 1;
          exit.opened = true;
          this.onEvent('sound', { type: 'exit_opened', x: exit.x, y: exit.y, z: exit.z });
        }
        return;
      }
    }

    // 3. Hack unhacked Computer
    const pc = this.computers.find(
      (c) => !c.hacked && distance2D(p, c) <= GAME_CONSTANTS.INTERACT_RANGE
    );
    if (pc) {
      pc.hackerId = p.id;
      pc.progress += dt / GAME_CONSTANTS.HACK_DURATION_SEC;

      // Skill check timer
      p.skillCheckTimer -= dt;
      if (p.skillCheckTimer <= 0 && !p.activeSkillCheck && pc.progress < 0.92) {
        p.skillCheckTimer = 5 + Math.random() * 5;
        const targetStart = 0.25 + Math.random() * 0.45;
        p.activeSkillCheck = {
          pcId: pc.id,
          targetStart,
          targetEnd: targetStart + 0.18
        };
        if (!p.isBot) {
          this.onEvent('skillcheck', { playerId: p.id, ...p.activeSkillCheck });
        }
      }

      if (pc.progress >= 1) {
        pc.progress = 1;
        pc.hacked = true;
        p.activeSkillCheck = null;
        this.computersHacked++;
        this.onEvent('sound', { type: 'pc_hacked', x: pc.x, y: pc.y, z: pc.z });

        if (this.computersHacked >= this.requiredComputers && !this.exitsPowered) {
          this.exitsPowered = true;
          this.onEvent('sound', { type: 'exits_powered', x: 0, y: 5, z: 0 });
          this.onEvent('ping', {
            x: this.exits[0]?.x || 0,
            y: 6,
            z: this.exits[0]?.z || -70,
            label: 'EXITS POWERED!',
            duration: 5.0
          });
        }
      }
    }
  }

  checkExitEscape(p) {
    if (!this.exitsPowered) return;
    for (const ex of this.exits) {
      if (ex.opened && distance2D(p, ex) <= 4.5) {
        p.status = PLAYER_STATUS.ESCAPED;
        this.onEvent('sound', { type: 'player_escaped', x: ex.x, y: ex.y, z: ex.z });
        break;
      }
    }
  }

  checkWinConditions() {
    const survivors = Array.from(this.players.values()).filter(
      (p) => p.role === ROLES.SURVIVOR
    );
    const activeRescuers = survivors.filter(
      (s) => s.status === PLAYER_STATUS.HEALTHY || s.status === PLAYER_STATUS.DOWNED
    );
    const frozenOrCarried = survivors.filter(
      (s) => s.status === PLAYER_STATUS.FROZEN || s.status === PLAYER_STATUS.CARRIED
    );
    const escaped = survivors.filter((s) => s.status === PLAYER_STATUS.ESCAPED);

    if (activeRescuers.length === 0 && frozenOrCarried.length === 0) {
      this.phase = MATCH_PHASE.ENDED;
      if (escaped.length > 0) {
        this.winner = 'survivors';
        this.winReason = `${escaped.length} Survivor(s) escaped the Facility!`;
      } else {
        this.winner = 'beast';
        this.winReason = 'The Beast eliminated all Survivors!';
      }
      return;
    }

    // If no healthy/downed survivors remain to rescue frozen ones
    if (activeRescuers.length === 0 && frozenOrCarried.length > 0 && escaped.length === 0) {
      this.phase = MATCH_PHASE.ENDED;
      this.winner = 'beast';
      this.winReason = 'All Survivors were captured by the Beast!';
      return;
    }

    if (this.timeRemaining <= 0) {
      this.phase = MATCH_PHASE.ENDED;
      if (escaped.length > 0) {
        this.winner = 'survivors';
        this.winReason = `Time expired — ${escaped.length} Survivor(s) escaped!`;
      } else {
        this.winner = 'beast';
        this.winReason = 'Time expired — Survivors failed to escape!';
      }
    }
  }

  getSnapshot() {
    return {
      phase: this.phase,
      timeRemaining: Math.ceil(this.timeRemaining),
      computersHacked: this.computersHacked,
      requiredComputers: this.requiredComputers,
      exitsPowered: this.exitsPowered,
      winner: this.winner,
      winReason: this.winReason,
      players: Array.from(this.players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        color: p.color,
        role: p.role,
        status: p.status,
        x: Number(p.x.toFixed(2)),
        y: Number(p.y.toFixed(2)),
        z: Number(p.z.toFixed(2)),
        yaw: Number(p.yaw.toFixed(3)),
        crouching: p.crouching,
        freezeHealth: Math.round(p.freezeHealth),
        carryingId: p.carryingId,
        swinging: p.swingAnimTimer > 0,
        runnerActive: p.runnerTimer > 0,
        runnerCooldown: Number(p.runnerCooldown.toFixed(1))
      })),
      computers: this.computers.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        z: c.z,
        ry: c.ry,
        progress: Number(c.progress.toFixed(3)),
        hacked: c.hacked,
        beingHacked: !!c.hackerId
      })),
      pods: this.pods.map((pd) => ({
        id: pd.id,
        x: pd.x,
        y: pd.y,
        z: pd.z,
        ry: pd.ry,
        occupantId: pd.occupantId,
        rescueProgress: Number(pd.rescueProgress.toFixed(3))
      })),
      exits: this.exits.map((ex) => ({
        id: ex.id,
        x: ex.x,
        y: ex.y,
        z: ex.z,
        ry: ex.ry,
        progress: Number(ex.progress.toFixed(3)),
        opened: ex.opened
      }))
    };
  }
}
