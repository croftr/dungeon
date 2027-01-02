import { Tween, Easing, Group } from '@tweenjs/tween.js';
import { changeZoom, changeSize, toggleFullscreen, resetPan, toggleMinimap } from './minimap.js';
import { getPartyMoveMs } from './equipment.js';

export const tweenGroup = new Group();
import { isPassable, cellToWorld, CELL, CELL_EXIT, dungeonMap, getFloorZoneAtCell } from './map.js';
import { playSoundByUrl } from './audio.js';
import { asset } from './assets.js';

// Floor zone definitions — add new zones here to give any buildFloorZone area
// special behaviour without touching player movement code.
const FLOOR_ZONE_DEFS = {
  swamp: {
    sound: '/sounds/elements/swamp.mp3',
    soundVolume: 0.6,
    speedFactor: 4, // multiplies move duration (4 = quarter speed / 75% reduction)
  },
  bridge: {
    sound: '/sounds/floor-creak.mp3',
    soundVolume: 0.7,
    speedFactor: 1, // normal walking speed (must be set — currentMoveMs multiplies by it)
    ringOut: true,  // play once per step and let it ring out (not cut on arrival)
    minInterval: 2000, // ms — min gap before the creak can play again (throttle)
  },
};

// Default footstep played on every move where the destination cell isn't in a
// floor zone with its own sound. One short clip per step, allowed to ring out
// naturally (not cut on arrival) with a slight random pitch so repeated steps
// don't sound identical.
const DEFAULT_MOVE_SOUND = '/sounds/actions/footstep.mp3';
const DEFAULT_MOVE_VOLUME = 0.85;

// ─────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────
export const FACING_NAMES = ['North', 'East', 'South', 'West'];
export const FACING_ANGLES = [0, -Math.PI / 2, Math.PI, Math.PI / 2]; // camera Y rotation

// dx/dz deltas per facing direction
const DIR = [
  { dx: 0, dz: -1 }, // 0 North
  { dx: 1, dz: 0 }, // 1 East
  { dx: 0, dz: 1 }, // 2 South
  { dx: -1, dz: 0 }, // 3 West
];

const MOVE_MS = 300; // baseline tween duration; encumbrance can stretch or block movement (see getPartyMoveMs)

// Resolves the active per-cell move duration, optionally scaled by a floor zone.
// Returns null when the party is overloaded (blocked).
function currentMoveMs(destRow, destCol) {
  const ms = getPartyMoveMs();
  if (ms === null) return null;
  const zone = destRow != null ? getFloorZoneAtCell(destRow, destCol) : null;
  const def = zone ? FLOOR_ZONE_DEFS[zone] : null;
  return def ? ms * def.speedFactor : ms;
}

// Only holds zone sounds (e.g. the swamp ambient) that should be cut when the
// move tween finishes. The default footstep is fire-and-forget — it isn't
// tracked here, so stopMoveSound() leaves it alone to ring out.
let _moveSoundSource = null;

// Timestamp of the last ringOut zone sound (e.g. bridge creak), used to throttle
// it via a zone's minInterval so it doesn't retrigger on every single step.
let _lastRingOutAt = 0;

function stopMoveSound() {
  if (_moveSoundSource) {
    try { _moveSoundSource.stop(); } catch (_) {}
    _moveSoundSource = null;
  }
}

// Plays the move sound for a step into (row, col). Floor zones with their own
// sound (swamp) play it for the slowed duration of the move and get cut on
// arrival; every other cell plays a single short footstep that rings out.
async function playMoveSound(row, col) {
  stopMoveSound();
  const zone = getFloorZoneAtCell(row, col);
  const def = zone ? FLOOR_ZONE_DEFS[zone] : null;
  if (def?.sound) {
    if (def.ringOut) {
      // Fire-and-forget: play once per step and let it ring out naturally,
      // like a footstep — don't track it as the cut-on-arrival move sound.
      // Throttle by minInterval so it doesn't retrigger on every step.
      const now = performance.now();
      if (now - _lastRingOutAt >= (def.minInterval ?? 0)) {
        _lastRingOutAt = now;
        playSoundByUrl(asset(def.sound), def.soundVolume ?? 0.6);
      }
    } else {
      _moveSoundSource = await playSoundByUrl(asset(def.sound), def.soundVolume ?? 0.6) ?? null;
    }
  } else {
    const pitch = 0.9 + Math.random() * 0.2; // ±10% so steps don't sound robotic
    playSoundByUrl(asset(DEFAULT_MOVE_SOUND), DEFAULT_MOVE_VOLUME, pitch);
  }
}

// ─────────────────────────────────────────────
//  PLAYER STATE
// ─────────────────────────────────────────────
export const player = {
  gridRow: 1,
  gridCol: 1,
  facing: 0,      // 0-3
  moving: false,  // input lock during tween
};

export let playerFrozen = false;
export function setPlayerFrozen(val) { playerFrozen = val; }

// Trap immobilization: blocks positional movement (forward/back/strafe) but
// allows turning and all other actions (attacks, skills, inventory, etc.).
export let playerTrapped = false;
export function setPlayerTrapped(val) { playerTrapped = val; }

// Callbacks set by main.js
let onMoved = () => { };
let onReached = () => { };
let isBlocked = () => false;
let getCellCameraOffset = () => null;

export function setCallbacks({ moved, reached, blocked, cellCameraOffset }) {
  onMoved = moved ?? onMoved;
  onReached = reached ?? onReached;
  isBlocked = blocked ?? isBlocked;
  getCellCameraOffset = cellCameraOffset ?? getCellCameraOffset;
}

// Resolves the resting world-space camera position for a grid cell, applying
// any per-cell standoff offset (e.g. half-square standoff for wall-adjacent
// chests/racks/cabinets) only when the player is facing the container. Walking
// past side-on or with back to the container stays centered on the tile.
export function playerWorldPos(row, col, facing = player.facing) {
  const w = cellToWorld(row, col);
  const off = getCellCameraOffset(row, col);
  if (off) {
    const dir = DIR[facing];
    if (dir && (dir.dx * off.dx + dir.dz * off.dz) < 0) {
      return { x: w.x + off.dx, y: w.y, z: w.z + off.dz };
    }
  }
  return w;
}

// ─────────────────────────────────────────────
//  SAVE / RESTORE
// ─────────────────────────────────────────────
export function capturePlayerState() {
  return {
    gridRow: player.gridRow,
    gridCol: player.gridCol,
    facing: player.facing,
  };
}

export function restorePlayerState(data, camera) {
  if (!data) return;
  player.gridRow = data.gridRow ?? player.gridRow;
  player.gridCol = data.gridCol ?? player.gridCol;
  player.facing = data.facing ?? player.facing;
  if (camera) {
    const w = playerWorldPos(player.gridRow, player.gridCol);
    camera.position.set(w.x, w.y, w.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = FACING_ANGLES[player.facing];
  }
}

// ─────────────────────────────────────────────
//  MOVEMENT
// ─────────────────────────────────────────────
let _cameraRef = null;
let _baseFov = 64;
let _flinchOutTween = null;
let _flinchBackTween = null;
let _critFovOutTween = null;
let _critFovBackTween = null;

export function triggerCameraFlinch(intensity = 1) {
  if (!_cameraRef) return;
  if (_flinchOutTween) { _flinchOutTween.stop(); _flinchOutTween = null; }
  if (_flinchBackTween) { _flinchBackTween.stop(); _flinchBackTween = null; }

  const kickPitch = -0.018 * intensity;
  const kickRoll = (Math.random() < 0.5 ? -1 : 1) * 0.014 * intensity;
  const cam = _cameraRef;

  _flinchBackTween = new Tween(cam.rotation, tweenGroup)
    .to({ x: 0, z: 0 }, 130)
    .easing(Easing.Quadratic.Out)
    .onComplete(() => {
      cam.rotation.x = 0;
      cam.rotation.z = 0;
      _flinchOutTween = null;
      _flinchBackTween = null;
    });

  _flinchOutTween = new Tween(cam.rotation, tweenGroup)
    .to({ x: kickPitch, z: kickRoll }, 55)
    .easing(Easing.Quadratic.Out)
    .chain(_flinchBackTween);

  _flinchOutTween.start();
}

export function triggerCritCameraPunch(isKill = false) {
  if (!_cameraRef) return;
  const cam = _cameraRef;

  // Damped FOV snap-in and return — feels like weight behind the blow
  if (_critFovOutTween) { _critFovOutTween.stop(); _critFovOutTween = null; }
  if (_critFovBackTween) { _critFovBackTween.stop(); _critFovBackTween = null; }

  const fovDrop = isKill ? 2.6 : 1.7;
  const fovState = { fov: cam.fov };

  _critFovBackTween = new Tween(fovState, tweenGroup)
    .to({ fov: _baseFov }, isKill ? 180 : 145)
    .easing(Easing.Quadratic.Out)
    .onUpdate(() => {
      cam.fov = fovState.fov;
      cam.updateProjectionMatrix();
    })
    .onComplete(() => {
      cam.fov = _baseFov;
      cam.updateProjectionMatrix();
      _critFovOutTween = null;
      _critFovBackTween = null;
    });

  _critFovOutTween = new Tween(fovState, tweenGroup)
    .to({ fov: _baseFov - fovDrop }, 48)
    .easing(Easing.Quadratic.Out)
    .onUpdate(() => {
      cam.fov = fovState.fov;
      cam.updateProjectionMatrix();
    })
    .chain(_critFovBackTween);

  _critFovOutTween.start();

  // Subtle rotational micro-kick (yields if a stronger incoming hit flinch is active)
  if (!_flinchOutTween && !_flinchBackTween) {
    const mult = isKill ? 1.35 : 1.0;
    const kickPitch = 0.0075 * mult;
    const kickRoll = (Math.random() < 0.5 ? -1 : 1) * 0.006 * mult;

    _flinchBackTween = new Tween(cam.rotation, tweenGroup)
      .to({ x: 0, z: 0 }, 125)
      .easing(Easing.Quadratic.Out)
      .onComplete(() => {
        cam.rotation.x = 0;
        cam.rotation.z = 0;
        _flinchOutTween = null;
        _flinchBackTween = null;
      });

    _flinchOutTween = new Tween(cam.rotation, tweenGroup)
      .to({ x: kickPitch, z: kickRoll }, 45)
      .easing(Easing.Quadratic.Out)
      .chain(_flinchBackTween);

    _flinchOutTween.start();
  }
}

export function initPlayer(startRow, startCol, camera, facing = 0) {
  _cameraRef = camera;
  _baseFov = camera.fov || 64;
  player.gridRow = startRow;
  player.gridCol = startCol;
  player.facing = facing;

  const w = playerWorldPos(startRow, startCol);
  camera.position.set(w.x, w.y, w.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = FACING_ANGLES[player.facing];
}

export function moveForward(camera, sign = 1) {
  if (player.moving || playerFrozen || playerTrapped) return;

  const dir = DIR[player.facing];
  const newRow = player.gridRow + dir.dz * sign;
  const newCol = player.gridCol + dir.dx * sign;

  const moveMs = currentMoveMs(newRow, newCol);
  if (moveMs === null) {
    // Overloaded — party can't move at all.
    bumpFeedback(camera);
    return;
  }

  if (!isPassable(newRow, newCol) || isBlocked(newRow, newCol)) {
    bumpFeedback(camera);
    return;
  }

  player.moving = true;
  player.gridRow = newRow;
  player.gridCol = newCol;

  playMoveSound(newRow, newCol);

  const target = playerWorldPos(newRow, newCol);
  const baseY = target.y;
  const startX = camera.position.x;
  const startZ = camera.position.z;
  const dist = Math.hypot(target.x - startX, target.z - startZ);
  const stepMs = Math.max(80, Math.round(moveMs * Math.min(1, Math.max(0.5, dist / CELL))));
  const progress = { t: 0 };

  const moveTween = new Tween(progress, tweenGroup)
    .to({ t: 1 }, stepMs)
    .easing(_isContinuousMoveHeld() ? Easing.Linear.None : Easing.Quadratic.InOut)
    .onUpdate(() => {
      camera.position.x = startX + (target.x - startX) * progress.t;
      camera.position.z = startZ + (target.z - startZ) * progress.t;
      camera.position.y = baseY + Math.sin(progress.t * Math.PI) * 0.018;
    })
    .onComplete(() => {
      if (player.gridRow !== newRow || player.gridCol !== newCol) {
        stopMoveSound();
        player.moving = false;
        return;
      }
      camera.position.set(target.x, baseY, target.z);
      stopMoveSound();
      player.moving = false;
      onMoved();
      if (player.gridRow !== newRow || player.gridCol !== newCol) return;
      if (dungeonMap[newRow]?.[newCol] === CELL_EXIT) { onReached(); return; }
      _drainQueuedOrHeldMove(camera);
    })
    .start();

  onMoved();
  if (player.gridRow !== newRow || player.gridCol !== newCol) {
    moveTween.stop();
    stopMoveSound();
    player.moving = false;
  }
}

export function turnPlayer(camera, sign = 1) {
  if (player.moving || playerFrozen) return;

  const moveMs = currentMoveMs();
  if (moveMs === null) {
    // Overloaded — even turning is gated for consistency with movement lock.
    bumpFeedback(camera);
    return;
  }

  player.moving = true;

  player.facing = ((player.facing + sign) + 4) % 4;

  const currentY = camera.rotation.y;
  const targetY = FACING_ANGLES[player.facing];

  // Shortest angular path
  let delta = targetY - currentY;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  const startX = camera.position.x;
  const startZ = camera.position.z;
  const targetPos = playerWorldPos(player.gridRow, player.gridCol, player.facing);
  const movePos = Math.abs(targetPos.x - startX) > 1e-4 || Math.abs(targetPos.z - startZ) > 1e-4;

  const turnMs = Math.round(moveMs * 0.72);
  const progress = { t: 0 };
  new Tween(progress, tweenGroup)
    .to({ t: 1 }, turnMs)
    .easing(Easing.Sinusoidal.InOut)
    .onUpdate(() => {
      camera.rotation.y = currentY + delta * progress.t;
      camera.rotation.z = -sign * Math.sin(progress.t * Math.PI) * 0.009;
      if (movePos) {
        camera.position.x = startX + (targetPos.x - startX) * progress.t;
        camera.position.z = startZ + (targetPos.z - startZ) * progress.t;
      }
    })
    .onComplete(() => {
      camera.rotation.y = targetY; // snap to exact value
      camera.rotation.z = 0;
      if (movePos) {
        camera.position.x = targetPos.x;
        camera.position.z = targetPos.z;
      }
      player.moving = false;
      onMoved();
      _drainQueuedOrHeldMove(camera);
    })
    .start();

  onMoved();
}

// sign =  1 → strafe right (perpendicular clockwise from facing)
// sign = -1 → strafe left  (perpendicular counter-clockwise from facing)
export function strafePlayer(camera, sign = 1) {
  if (player.moving || playerFrozen || playerTrapped) return;

  // The strafe direction is 90° to the right of current facing (+1 turn),
  // or 90° to the left (-1 turn), without changing player.facing.
  const strafeDir = DIR[((player.facing + sign) + 4) % 4];
  const newRow = player.gridRow + strafeDir.dz;
  const newCol = player.gridCol + strafeDir.dx;

  const moveMs = currentMoveMs(newRow, newCol);
  if (moveMs === null) {
    bumpFeedback(camera);
    return;
  }

  if (!isPassable(newRow, newCol) || isBlocked(newRow, newCol)) {
    bumpFeedback(camera);
    return;
  }

  player.moving = true;
  player.gridRow = newRow;
  player.gridCol = newCol;

  playMoveSound(newRow, newCol);

  const target = playerWorldPos(newRow, newCol);
  const baseY = target.y;
  const startX = camera.position.x;
  const startZ = camera.position.z;
  const dist = Math.hypot(target.x - startX, target.z - startZ);
  const stepMs = Math.max(80, Math.round(moveMs * Math.min(1, Math.max(0.5, dist / CELL))));
  const progress = { t: 0 };

  const strafeTween = new Tween(progress, tweenGroup)
    .to({ t: 1 }, stepMs)
    .easing(_isContinuousMoveHeld() ? Easing.Linear.None : Easing.Quadratic.InOut)
    .onUpdate(() => {
      camera.position.x = startX + (target.x - startX) * progress.t;
      camera.position.z = startZ + (target.z - startZ) * progress.t;
      camera.position.y = baseY + Math.sin(progress.t * Math.PI) * 0.015;
    })
    .onComplete(() => {
      if (player.gridRow !== newRow || player.gridCol !== newCol) {
        stopMoveSound();
        player.moving = false;
        return;
      }
      camera.position.set(target.x, baseY, target.z);
      stopMoveSound();
      player.moving = false;
      onMoved();
      if (player.gridRow !== newRow || player.gridCol !== newCol) return;
      if (dungeonMap[newRow]?.[newCol] === CELL_EXIT) { onReached(); return; }
      _drainQueuedOrHeldMove(camera);
    })
    .start();

  onMoved();
  if (player.gridRow !== newRow || player.gridCol !== newCol) {
    strafeTween.stop();
    stopMoveSound();
    player.moving = false;
  }
}

// Brief recoil when walking into a wall — guarded so rapid taps never drift off tile center
let _bumping = false;
function bumpFeedback(camera) {
  if (_bumping) return;
  _bumping = true;
  const dir = DIR[player.facing];
  const bump = 0.12;
  const origin = playerWorldPos(player.gridRow, player.gridCol);

  new Tween(camera.position, tweenGroup)
    .to({ x: origin.x + dir.dx * bump, z: origin.z + dir.dz * bump }, 80)
    .easing(Easing.Quadratic.Out)
    .chain(
      new Tween(camera.position, tweenGroup)
        .to({ x: origin.x, z: origin.z }, 100)
        .easing(Easing.Quadratic.In)
        .onComplete(() => {
          camera.position.x = origin.x;
          camera.position.z = origin.z;
          _bumping = false;
        })
    )
    .start();
}

// ─────────────────────────────────────────────
//  RANGE HELPERS
// ─────────────────────────────────────────────

/**
 * Returns the grid deltas (dx, dz) for the direction the player is facing.
 */
export function facingDir() {
  return DIR[player.facing];
}

/**
 * Returns true if the given grid cell (targetRow, targetCol) is directly in
 * front of the player within `maxSteps` steps along the facing direction.
 * The cell must be along the exact forward axis — no diagonals.
 *
 * @param {number} targetRow
 * @param {number} targetCol
 * @param {number} maxSteps  — 1 for melee, 8 for ranged
 */
export function isInFrontOfPlayer(targetRow, targetCol, maxSteps = 1) {
  const dir = DIR[player.facing];
  for (let step = 1; step <= maxSteps; step++) {
    const checkRow = player.gridRow + dir.dz * step;
    const checkCol = player.gridCol + dir.dx * step;
    if (checkRow === targetRow && checkCol === targetCol) return true;
    // A wall in an intermediate cell blocks both detection and projectiles
    if (!isPassable(checkRow, checkCol)) return false;
  }
  return false;
}

/**
 * Distance in grid cells from the player's cell center to the near face of the
 * first impassable cell (wall / closed portcullis) straight ahead, capped at
 * `maxSteps`. E.g. wall immediately ahead (step 1) → 0.5; 1 open cell → 1.5.
 */
export function getForwardCorridorDistance(maxSteps = 20) {
  const dir = DIR[player.facing];
  for (let step = 1; step <= maxSteps; step++) {
    const checkRow = player.gridRow + dir.dz * step;
    const checkCol = player.gridCol + dir.dx * step;
    if (!isPassable(checkRow, checkCol)) {
      return step - 0.5;
    }
  }
  return maxSteps;
}

// ─────────────────────────────────────────────
//  INPUT (held-key continuous movement + 1-step input buffer)
// ─────────────────────────────────────────────
const _heldMoveKeys = new Set();
let _queuedMoveKey = null;
let _moveKeyHandlers = null;

function _normalizeKey(key) {
  return key && key.length === 1 ? key.toLowerCase() : key;
}

function _isContinuousMoveHeld() {
  for (const k of _heldMoveKeys) {
    if (k === 'w' || k === 'ArrowUp' || k === 's' || k === 'ArrowDown' || k === 'a' || k === 'd') {
      return true;
    }
  }
  return false;
}

function _drainQueuedOrHeldMove(camera) {
  if (!_moveKeyHandlers || playerFrozen) return;
  if (_queuedMoveKey) {
    const k = _queuedMoveKey;
    _queuedMoveKey = null;
    if (_moveKeyHandlers[k]) {
      _moveKeyHandlers[k]();
      return;
    }
  }
  for (const k of _heldMoveKeys) {
    if (_moveKeyHandlers[k]) {
      _moveKeyHandlers[k]();
      return;
    }
  }
}

export function initInput(camera) {
  _moveKeyHandlers = {
    'w': () => moveForward(camera, 1),
    'ArrowUp': () => moveForward(camera, 1),
    's': () => moveForward(camera, -1),
    'ArrowDown': () => moveForward(camera, -1),
    'q': () => turnPlayer(camera, -1),
    'ArrowLeft': () => turnPlayer(camera, -1),
    'e': () => turnPlayer(camera, 1),
    'ArrowRight': () => turnPlayer(camera, 1),
    'a': () => strafePlayer(camera, -1),
    'd': () => strafePlayer(camera, 1),
  };

  const utilityKeyMap = {
    'Tab': () => toggleMinimap(),
    'm': () => toggleMinimap(),
    '=': () => {
      const wrap = document.getElementById('minimap-wrap');
      if (!wrap.classList.contains('hud-hidden')) changeZoom(0.25);
    },
    '-': () => {
      const wrap = document.getElementById('minimap-wrap');
      if (!wrap.classList.contains('hud-hidden')) changeZoom(-0.25);
    },
    '[': () => {
      const wrap = document.getElementById('minimap-wrap');
      if (!wrap.classList.contains('hud-hidden')) changeSize(-40);
    },
    ']': () => {
      const wrap = document.getElementById('minimap-wrap');
      if (!wrap.classList.contains('hud-hidden')) changeSize(40);
    },
    'f': () => {
      const wrap = document.getElementById('minimap-wrap');
      if (!wrap.classList.contains('hud-hidden')) toggleFullscreen();
    },
    // Z / X — simulate left / right mouse click at current cursor position
    'z': () => simulateMouseAction('click', 0),
    'x': () => simulateMouseAction('contextmenu', 2),
  };

  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = _normalizeKey(e.key);
    if (_moveKeyHandlers[k]) {
      e.preventDefault();
      _heldMoveKeys.add(k);
      if (player.moving) {
        if (!e.repeat) _queuedMoveKey = k;
      } else {
        _moveKeyHandlers[k]();
      }
      return;
    }
    const handler = utilityKeyMap[k];
    if (handler) { e.preventDefault(); handler(); }
  });

  document.addEventListener('keyup', (e) => {
    const k = _normalizeKey(e.key);
    _heldMoveKeys.delete(k);
  });

  window.addEventListener('blur', () => {
    _heldMoveKeys.clear();
    _queuedMoveKey = null;
  });
}

// Track cursor position so Z/X can fire synthetic clicks at it
let _lastMouseX = window.innerWidth / 2;
let _lastMouseY = window.innerHeight / 2;
window.addEventListener('mousemove', (e) => {
  _lastMouseX = e.clientX;
  _lastMouseY = e.clientY;
});

function simulateMouseAction(type, button) {
  const target = document.elementFromPoint(_lastMouseX, _lastMouseY);
  if (!target) return;
  const evt = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: _lastMouseX,
    clientY: _lastMouseY,
    screenX: _lastMouseX,
    screenY: _lastMouseY,
    button,
    buttons: button === 0 ? 1 : 2,
  });
  target.dispatchEvent(evt);
}

