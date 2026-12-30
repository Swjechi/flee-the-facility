export const ROLES = {
  SURVIVOR: 'survivor',
  BEAST: 'beast',
  SPECTATOR: 'spectator'
};

export const PLAYER_STATUS = {
  HEALTHY: 'healthy',
  DOWNED: 'downed',
  CARRIED: 'carried',
  FROZEN: 'frozen',
  ESCAPED: 'escaped',
  DEAD: 'dead'
};

export const MATCH_PHASE = {
  LOBBY: 'lobby',
  PLAYING: 'playing',
  ENDED: 'ended'
};

export const GAME_CONSTANTS = {
  TICK_RATE: 20,
  ROUND_DURATION_SEC: 600, // 10 minutes
  SURVIVOR_SPEED: 16,
  SURVIVOR_CROUCH_SPEED: 9,
  SURVIVOR_DOWNED_SPEED: 5,
  BEAST_SPEED: 17.5,
  BEAST_CARRY_SPEED: 13.5,
  BEAST_RUNNER_SPEED: 24.5,
  BEAST_RUNNER_DURATION_SEC: 4.0,
  BEAST_RUNNER_COOLDOWN_SEC: 18.0,
  JUMP_VELOCITY: 20,
  GRAVITY: 55,
  PLAYER_RADIUS: 1.1,
  PLAYER_HEIGHT_STAND: 5.0,
  PLAYER_HEIGHT_CROUCH: 2.4,
  HACK_DURATION_SEC: 16.0, // ~16s per PC
  SKILLCHECK_FAIL_REGRESS: 0.12,
  SKILLCHECK_BONUS: 0.08,
  RESCUE_DURATION_SEC: 2.5,
  EXIT_OPEN_DURATION_SEC: 8.0,
  FREEZE_DRAIN_PER_SEC: 1.8, // ~55s to freeze out
  BEAST_SWING_COOLDOWN_SEC: 1.4,
  BEAST_HIT_RANGE: 6.0,
  INTERACT_RANGE: 6.5,
  HEARTBEAT_MAX_DIST: 48.0
};

export const MSG = {
  // Client -> Server
  CREATE_ROOM: 'create_room',
  JOIN_ROOM: 'join_room',
  LEAVE_ROOM: 'leave_room',
  ADD_BOT: 'add_bot',
  REMOVE_BOT: 'remove_bot',
  UPLOAD_MAP: 'upload_map',
  START_MATCH: 'start_match',
  RETURN_LOBBY: 'return_lobby',
  INPUT_STATE: 'input_state',
  INTERACT: 'interact',
  SKILLCHECK_RESULT: 'skillcheck_result',
  BEAST_ATTACK: 'beast_attack',
  BEAST_ABILITY: 'beast_ability',

  // Server -> Client
  ROOM_JOINED: 'room_joined',
  LOBBY_STATE: 'lobby_state',
  MATCH_STARTED: 'match_started',
  STATE_SNAPSHOT: 'state_snapshot',
  SKILLCHECK_TRIGGER: 'skillcheck_trigger',
  EVENT_SOUND: 'event_sound',
  EVENT_PING: 'event_ping',
  MATCH_ENDED: 'match_ended',
  ERROR: 'error'
};
