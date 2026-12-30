import { GAME_CONSTANTS, MSG, PLAYER_STATUS, ROLES } from '../shared/protocol.js';
import { distance2D } from '../shared/physics.js';
import { SceneManager } from './SceneManager.js';
import { CameraController } from './CameraController.js';
import { AudioManager } from './AudioManager.js';

const canvas = document.getElementById('game-canvas');
const sceneMgr = new SceneManager(canvas);
const cameraCtrl = new CameraController(sceneMgr.camera, canvas);
const audioMgr = new AudioManager();

// UI Elements
const menuScreen = document.getElementById('menu-screen');
const lobbyScreen = document.getElementById('lobby-screen');
const endScreen = document.getElementById('end-screen');
const hud = document.getElementById('hud');

const playerNameInput = document.getElementById('player-name');
const serverUrlInput = document.getElementById('server-url');
const wsParam = new URLSearchParams(location.search).get('ws');
if (wsParam) {
  serverUrlInput.value = wsParam;
} else if (location.protocol.startsWith('http')) {
  const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  serverUrlInput.value = `${wsProto}//${location.host}/ws`;
}
const roomCodeInput = document.getElementById('room-code-input');
const menuError = document.getElementById('menu-error');
const lobbyError = document.getElementById('lobby-error');

const lobbyCodeEl = document.getElementById('lobby-code');
const lobbyMapNameEl = document.getElementById('lobby-map-name');
const lobbyMapStatsEl = document.getElementById('lobby-map-stats');
const lobbyPlayersEl = document.getElementById('lobby-players');
const hostControlsEl = document.getElementById('host-controls');

const hudRoleEl = document.getElementById('hud-role');
const hudObjectiveEl = document.getElementById('hud-objective');
const hudTimerEl = document.getElementById('hud-timer');
const hudPlayersEl = document.getElementById('hud-players');
const hudPromptEl = document.getElementById('hud-prompt');
const beastHudEl = document.getElementById('beast-hud');
const runnerStatusEl = document.getElementById('runner-status');

const skillcheckBox = document.getElementById('skillcheck-box');
const skillcheckZone = document.getElementById('skillcheck-zone');
const skillcheckNeedle = document.getElementById('skillcheck-needle');

const endTitleEl = document.getElementById('end-title');
const endReasonEl = document.getElementById('end-reason');
const btnReturnLobby = document.getElementById('btn-return-lobby');

let ws = null;
let clientId = null;
let isHost = false;
let inMatch = false;
let latestSnapshot = null;
let activeSkillCheck = null;

// Input state
const keys = new Set();
let crouchToggled = false;

function connectAndSend(type, payload) {
  audioMgr.unlock();
  menuError.textContent = '';
  const url = serverUrlInput.value.trim() || 'ws://localhost:8080';

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
    return;
  }

  ws = new WebSocket(url);
  ws.onopen = () => {
    ws.send(JSON.stringify({ type, payload }));
  };
  ws.onerror = () => {
    menuError.textContent = `Could not connect to server at ${url}`;
  };
  ws.onclose = () => {
    if (inMatch) {
      inMatch = false;
      showScreen('menu');
      menuError.textContent = 'Disconnected from server.';
    }
  };
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    handleServerMessage(msg.type, msg.payload);
  };
}

function send(type, payload = {}) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload }));
  }
}

function showScreen(name) {
  menuScreen.classList.toggle('active', name === 'menu');
  lobbyScreen.classList.toggle('active', name === 'lobby');
  endScreen.classList.toggle('active', name === 'end');
  hud.classList.toggle('hidden', name !== 'game');
}

function handleServerMessage(type, payload) {
  switch (type) {
    case MSG.ROOM_JOINED:
      clientId = payload.clientId;
      lobbyCodeEl.textContent = payload.code;
      showScreen('lobby');
      break;

    case MSG.LOBBY_STATE:
      isHost = payload.hostId === clientId;
      inMatch = false;
      showScreen('lobby');
      lobbyCodeEl.textContent = payload.code;
      lobbyMapNameEl.textContent = payload.mapName;
      lobbyMapStatsEl.textContent = `${payload.mapStats.computers} PCs • ${payload.mapStats.pods} Pods • ${payload.mapStats.exits} Exits`;
      hostControlsEl.classList.toggle('hidden', !isHost);
      lobbyPlayersEl.innerHTML = payload.players
        .map(
          (p) => `
          <div class="player-row">
            <span>${p.name}</span>
            <span class="tag ${p.isHost ? 'host' : ''}">${p.isHost ? 'HOST' : p.isBot ? 'AI BOT' : 'PLAYER'}</span>
          </div>`
        )
        .join('');
      break;

    case MSG.MATCH_STARTED:
      inMatch = true;
      latestSnapshot = payload.snapshot;
      sceneMgr.loadMap(payload.map);
      showScreen('game');
      break;

    case MSG.STATE_SNAPSHOT:
      latestSnapshot = payload;
      updateHUD(payload);
      break;

    case MSG.SKILLCHECK_TRIGGER:
      startSkillCheck(payload);
      break;

    case MSG.EVENT_SOUND:
      audioMgr.playEvent(payload.type);
      break;

    case MSG.EVENT_PING:
      sceneMgr.addPing(payload);
      break;

    case MSG.MATCH_ENDED:
      inMatch = false;
      if (document.pointerLockElement) document.exitPointerLock();
      endTitleEl.textContent =
        payload.winner === 'survivors' ? 'SURVIVORS ESCAPED!' : 'THE BEAST WINS!';
      endReasonEl.textContent = payload.winReason;
      btnReturnLobby.classList.toggle('hidden', !isHost);
      showScreen('end');
      break;

    case MSG.ERROR:
      menuError.textContent = payload.message;
      lobbyError.textContent = payload.message;
      break;
  }
}

function startSkillCheck(sc) {
  activeSkillCheck = {
    ...sc,
    pos: 0,
    speed: 0.95
  };
  skillcheckZone.style.left = `${sc.targetStart * 100}%`;
  skillcheckZone.style.width = `${(sc.targetEnd - sc.targetStart) * 100}%`;
  skillcheckBox.classList.remove('hidden');
}

function resolveSkillCheck(pressed) {
  if (!activeSkillCheck) return;
  const hit =
    pressed &&
    activeSkillCheck.pos >= activeSkillCheck.targetStart &&
    activeSkillCheck.pos <= activeSkillCheck.targetEnd;
  send(MSG.SKILLCHECK_RESULT, { success: hit });
  activeSkillCheck = null;
  skillcheckBox.classList.add('hidden');
}

function updateHUD(snap) {
  const me = snap.players.find((p) => p.id === clientId);
  if (!me) return;

  const isBeast = me.role === ROLES.BEAST;
  hudRoleEl.textContent = isBeast ? 'BEAST' : 'SURVIVOR';
  hudRoleEl.classList.toggle('beast', isBeast);
  beastHudEl.classList.toggle('hidden', !isBeast);

  if (isBeast) {
    runnerStatusEl.textContent = me.runnerActive
      ? '[Q] Runner: ACTIVE!'
      : me.runnerCooldown > 0
        ? `[Q] Runner: ${me.runnerCooldown}s`
        : '[Q] Runner: READY';
  }

  hudObjectiveEl.textContent = snap.exitsPowered
    ? 'EXITS POWERED — ESCAPE!'
    : `COMPUTERS: ${snap.computersHacked} / ${snap.requiredComputers}`;

  const mins = Math.floor(snap.timeRemaining / 60);
  const secs = String(snap.timeRemaining % 60).padStart(2, '0');
  hudTimerEl.textContent = `${mins}:${secs}`;

  hudPlayersEl.innerHTML = snap.players
    .filter((p) => p.role === ROLES.SURVIVOR)
    .map((p) => {
      const statusText =
        p.status === PLAYER_STATUS.FROZEN
          ? `FROZEN (${p.freezeHealth}%)`
          : p.status.toUpperCase();
      return `
        <div class="hud-player-card">
          <div>${p.name}</div>
          <div class="status ${p.status}">${statusText}</div>
        </div>`;
    })
    .join('');

  // Heartbeat for Survivors
  if (!isBeast && me.status === PLAYER_STATUS.HEALTHY) {
    const beast = snap.players.find((p) => p.role === ROLES.BEAST);
    if (beast) {
      audioMgr.updateHeartbeat(distance2D(me, beast), GAME_CONSTANTS.HEARTBEAT_MAX_DIST);
    }
  }

  // Contextual Interaction Prompt
  let prompt = '';
  if (isBeast) {
    if (me.carryingId) {
      const pod = snap.pods.find((pd) => !pd.occupantId && distance2D(me, pd) <= GAME_CONSTANTS.INTERACT_RANGE);
      if (pod) prompt = '[E] Freeze Survivor in Pod';
    } else {
      const downed = snap.players.find(
        (p) => p.status === PLAYER_STATUS.DOWNED && distance2D(me, p) <= GAME_CONSTANTS.INTERACT_RANGE
      );
      if (downed) prompt = `[E] Pick up ${downed.name}`;
    }
  } else if (me.status === PLAYER_STATUS.HEALTHY) {
    const pod = snap.pods.find((pd) => pd.occupantId && distance2D(me, pd) <= GAME_CONSTANTS.INTERACT_RANGE);
    if (pod) {
      prompt = `[E] Rescuing Teammate (${Math.round(pod.rescueProgress * 100)}%)`;
    } else if (snap.exitsPowered) {
      const exit = snap.exits.find((ex) => !ex.opened && distance2D(me, ex) <= GAME_CONSTANTS.INTERACT_RANGE);
      if (exit) prompt = `[E] Opening Exit (${Math.round(exit.progress * 100)}%)`;
    }
    if (!prompt) {
      const pc = snap.computers.find((c) => !c.hacked && distance2D(me, c) <= GAME_CONSTANTS.INTERACT_RANGE);
      if (pc) prompt = `[E] Hacking Computer (${Math.round(pc.progress * 100)}%)`;
    }
  }

  hudPromptEl.textContent = prompt;
  hudPromptEl.classList.toggle('hidden', !prompt);
}

// Button Listeners
document.getElementById('btn-create-room').onclick = () => {
  connectAndSend(MSG.CREATE_ROOM, { name: playerNameInput.value.trim() || 'Player' });
};

document.getElementById('btn-join-room').onclick = () => {
  connectAndSend(MSG.JOIN_ROOM, {
    code: roomCodeInput.value.trim().toUpperCase(),
    name: playerNameInput.value.trim() || 'Player'
  });
};

document.getElementById('btn-add-bot').onclick = () => send(MSG.ADD_BOT);
document.getElementById('btn-remove-bot').onclick = () => send(MSG.REMOVE_BOT);
document.getElementById('btn-start-match').onclick = () => send(MSG.START_MATCH);
document.getElementById('btn-leave-room').onclick = () => {
  send(MSG.LEAVE_ROOM);
  showScreen('menu');
};
btnReturnLobby.onclick = () => send(MSG.RETURN_LOBBY);

document.getElementById('rbxlx-file-input').onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const xml = await file.text();
  send(MSG.UPLOAD_MAP, { xml, name: file.name.replace(/\.(rbxlx|xml)$/i, '') });
};

// Gameplay Input
canvas.addEventListener('click', () => {
  if (!inMatch) return;
  audioMgr.unlock();
  if (!cameraCtrl.isLocked) {
    cameraCtrl.lock();
  } else {
    send(MSG.BEAST_ATTACK);
  }
});

window.addEventListener('keydown', (e) => {
  if (!inMatch) return;
  const code = e.code;
  keys.add(code);

  if (code === 'KeyC' || code === 'ControlLeft') {
    crouchToggled = !crouchToggled;
  }
  if (code === 'KeyF') {
    send(MSG.BEAST_ATTACK);
  }
  if (code === 'KeyQ' || code === 'ShiftLeft') {
    send(MSG.BEAST_ABILITY);
  }
  if (code === 'Space' && activeSkillCheck) {
    e.preventDefault();
    resolveSkillCheck(true);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Main Render & Input Loop
let lastTime = performance.now();
let lastInputSend = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (inMatch && latestSnapshot) {
    // Update Skill Check needle
    if (activeSkillCheck) {
      activeSkillCheck.pos += activeSkillCheck.speed * dt;
      skillcheckNeedle.style.left = `${activeSkillCheck.pos * 100}%`;
      if (activeSkillCheck.pos >= 1) {
        resolveSkillCheck(false);
      }
    }

    // Send input at ~20Hz
    if (now - lastInputSend >= 50) {
      lastInputSend = now;
      let fwd = 0;
      let right = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;

      const sin = Math.sin(cameraCtrl.yaw);
      const cos = Math.cos(cameraCtrl.yaw);
      const moveX = right * cos - fwd * sin;
      const moveZ = -right * sin - fwd * cos;

      send(MSG.INPUT_STATE, {
        moveX,
        moveZ,
        yaw: cameraCtrl.yaw,
        jump: keys.has('Space') && !activeSkillCheck,
        crouch: crouchToggled,
        interact: keys.has('KeyE')
      });
    }

    sceneMgr.syncSnapshot(latestSnapshot, clientId, dt);
    const me = latestSnapshot.players.find((p) => p.id === clientId);
    if (me) {
      cameraCtrl.update(me, me.crouching, sceneMgr.collidableMeshes);
    }
  }

  sceneMgr.render();
}

requestAnimationFrame(loop);
