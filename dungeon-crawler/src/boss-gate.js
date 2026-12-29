// ─────────────────────────────────────────────────────────────────────────────
//  BOSS GATE SYSTEM — Atmospheric boss-lair telegraphs, confirmation modal,
//  in-engine gate reveal choreography, arena lock-in slam, and victory unlock.
//
//  No save-game state lives here: all persistent flags stay in objects.js
//  `_state` and monster.js `_collections.killedBosses`.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { Tween, Easing } from '@tweenjs/tween.js';
import { asset } from './assets.js';
import { CELL, CELL_FLOOR, CELL_PORTCULLIS, dungeonMap } from './map.js';
import { player, FACING_ANGLES, setPlayerFrozen } from './player.js';
import { playSoundByUrl, setZoneMusic } from './audio.js';
import { showBossBanner } from './dramatic-banner.js';
import { showNpcSubtitle } from './npc-subtitle.js';
import { createBossGateDust, createBossGateSlamDust } from './particles.js';

// Ephemeral per-level refs cleared on level change
let _bossGateLights = []; // { light, baseIntensity, phase, isSpill, surgeTarget }
let _ambientGrowlTimer = 3.5;
let _revealActive = false;
let _modalOpen = false;

export function isBossGateRevealActive() {
  return _revealActive || _modalOpen;
}

export function clearBossGateEffects() {
  _bossGateLights = [];
  _ambientGrowlTimer = 3.5;
  _revealActive = false;
  closeBossGateModal();
}

export function registerBossGateLight(light, { baseIntensity = 2.4, isSpill = false } = {}) {
  _bossGateLights.push({
    light,
    baseIntensity,
    phase: Math.random() * Math.PI * 2,
    isSpill,
    surge: 0,
    calmed: false,
  });
}

/**
 * Calm the boss gate lights (dim crimson to warm embers) after the boss is slain.
 */
export function calmBossGateLights() {
  for (const entry of _bossGateLights) {
    entry.calmed = true;
    if (entry.isSpill) {
      entry.baseIntensity = 0.55;
      entry.light.color.setHex(0xff8844);
    } else {
      entry.baseIntensity = 1.45;
      entry.light.color.setHex(0xff8c3a);
    }
  }
}

/**
 * Per-frame update called from updateObjects(dt):
 *  - Flickers the flanking blood-brazier lights and crimson lair spill light
 *  - Plays muffled ambient ogre growls when the player lingers near the closed gate
 */
export function updateBossGateAtmosphere(dt, { level, isGateOpen, isBossAlive, gateRow = 8, gateCol = 3 } = {}) {
  const now = performance.now() * 0.001;

  for (const entry of _bossGateLights) {
    if (!entry.light) continue;
    const wave =
      Math.sin(now * 6.3 + entry.phase) * 0.14 +
      Math.sin(now * 13.7 + entry.phase * 1.7) * 0.07;
    if (entry.surge > 0) {
      entry.surge = Math.max(0, entry.surge - dt * 0.9);
    }
    const base = entry.baseIntensity + entry.surge;
    entry.light.intensity = Math.max(0.2, base * (1 + wave));
  }

  // Ambient muffled growl from behind the closed Level 1 Ogre boss gate
  if (level === 1 && !isGateOpen && isBossAlive && !_revealActive && !_modalOpen) {
    const dist = Math.abs(player.gridRow - gateRow) + Math.abs(player.gridCol - gateCol);
    if (dist <= 2) {
      _ambientGrowlTimer -= dt;
      if (_ambientGrowlTimer <= 0) {
        const vol = dist <= 1 ? 0.42 : 0.24;
        playSoundByUrl(asset('/sounds/boss/ogre-ambient-growl.mp3'), vol, 0.94 + Math.random() * 0.1);
        _ambientGrowlTimer = 9.5 + Math.random() * 4.5;
      }
    } else if (_ambientGrowlTimer < 2.2) {
      _ambientGrowlTimer = 2.2;
    }
  }
}

export function closeBossGateModal() {
  const existing = document.getElementById('boss-gate-modal-overlay');
  if (existing) existing.remove();
  _modalOpen = false;
}

/**
 * Shows an atmospheric crimson-and-iron confirmation modal before raising a boss gate.
 */
export function showBossGateConfirmModal({
  eyebrow = 'LEVEL I BOSS LAIR',
  title = "The Ogre's Chamber",
  body = 'Heavy, ragged breathing echoes from beyond the blood-rusted iron bars. A hulking presence prowls the darkness within.',
  hint = 'Ensure your party is healed and prepared before raising the gate.',
  confirmLabel = 'Raise the Gate',
  cancelLabel = 'Step Back',
  onConfirm,
  onCancel,
} = {}) {
  if (_modalOpen || _revealActive) return;
  _modalOpen = true;

  const overlay = document.createElement('div');
  overlay.id = 'boss-gate-modal-overlay';
  overlay.innerHTML = `
    <div class="boss-gate-modal" role="dialog" aria-modal="true">
      <div class="boss-gate-modal-crest">&#9760;</div>
      <div class="boss-gate-modal-eyebrow"></div>
      <h2 class="boss-gate-modal-title"></h2>
      <div class="boss-gate-modal-rule"></div>
      <p class="boss-gate-modal-body"></p>
      <p class="boss-gate-modal-hint"></p>
      <div class="boss-gate-modal-actions">
        <button type="button" class="boss-gate-btn boss-gate-btn-cancel"></button>
        <button type="button" class="boss-gate-btn boss-gate-btn-confirm"></button>
      </div>
    </div>
  `;

  overlay.querySelector('.boss-gate-modal-eyebrow').textContent = eyebrow;
  overlay.querySelector('.boss-gate-modal-title').textContent = title;
  overlay.querySelector('.boss-gate-modal-body').textContent = body;
  overlay.querySelector('.boss-gate-modal-hint').textContent = hint;
  const cancelBtn = overlay.querySelector('.boss-gate-btn-cancel');
  const confirmBtn = overlay.querySelector('.boss-gate-btn-confirm');
  cancelBtn.textContent = cancelLabel;
  confirmBtn.textContent = confirmLabel;

  const cleanup = () => {
    window.removeEventListener('keydown', onKey);
    overlay.classList.remove('bg-open');
    _modalOpen = false;
    setTimeout(() => overlay.remove(), 220);
  };

  const handleCancel = () => {
    cleanup();
    if (onCancel) onCancel();
  };

  const handleConfirm = () => {
    cleanup();
    if (onConfirm) onConfirm();
  };

  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleConfirm();
    }
  };

  cancelBtn.addEventListener('click', handleCancel);
  confirmBtn.addEventListener('click', handleConfirm);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) handleCancel();
  });
  window.addEventListener('keydown', onKey);

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('bg-open'));
}

function _getOrCreateVignette() {
  let el = document.getElementById('boss-reveal-vignette');
  if (!el) {
    el = document.createElement('div');
    el.id = 'boss-reveal-vignette';
    document.body.appendChild(el);
  }
  return el;
}

/**
 * Shortest signed angular delta from `from` to `to` in [-PI, PI].
 */
function _shortestAngleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Choreographed ~4.2s in-engine boss gate reveal (replaces video cutscene):
 *  1. Freezes movement & smoothly turns the camera North toward the gate.
 *  2. Raises the portcullis slowly (4.0s) with grinding iron SFX, dust/ember
 *     cascade, surging crimson lair light, and pulsing camera rumble.
 *  3. Turns the Ogre toward the doorway & unleashes its roar + camera jolt +
 *     starts ogre-room.mp3 immediately.
 *  4. Sweeps the crimson Souls-style boss banner across the screen.
 *  5. Smoothly returns control to the player.
 */
export function playBossGateReveal({
  camera,
  tweenGroup,
  portcullis,
  bossMonster,
  targetFacing = 0, // 0 = North
  eyebrow = 'LEVEL I GUARDIAN',
  title = 'THE OGRE',
  subtitle = 'Brute Tyrant of the Western Dungeon',
  zoneMusicUrl = '/sounds/backing/ogre-room.mp3',
  onComplete,
} = {}) {
  if (_revealActive || !portcullis) {
    if (onComplete) onComplete();
    return;
  }
  _revealActive = true;
  setPlayerFrozen(true);

  const vignette = _getOrCreateVignette();
  vignette.classList.add('brv-active');

  // Mark gate open immediately for state consistency, raise mesh slowly
  portcullis.isOpen = true;
  const gatePos = new THREE.Vector3(portcullis.x, 0, portcullis.z);

  // Heavy grinding winch sound + archway dust & crimson embers
  playSoundByUrl(asset('/sounds/boss/boss-gate-grind.mp3'), 0.85, 1.0);
  createBossGateDust(gatePos, 3500);

  // Surge crimson spill light inside the lair as the gate lifts
  for (const entry of _bossGateLights) {
    entry.surge = entry.isSpill ? 4.2 : 1.6;
  }

  // Slow heavy portcullis lift (4.0s)
  if (portcullis.mesh && tweenGroup) {
    new Tween(portcullis.mesh.position, tweenGroup)
      .to({ y: 3.3 }, 4000)
      .easing(Easing.Quadratic.InOut)
      .onComplete(() => {
        if (dungeonMap[portcullis.gridRow]) {
          dungeonMap[portcullis.gridRow][portcullis.gridCol] = CELL_FLOOR;
        }
      })
      .start();
  } else if (dungeonMap[portcullis.gridRow]) {
    dungeonMap[portcullis.gridRow][portcullis.gridCol] = CELL_FLOOR;
  }

  // Face the Ogre toward the opening gate so the player sees it looming inside
  if (bossMonster && bossMonster.alive && bossMonster.mesh) {
    const dx = portcullis.x - bossMonster.mesh.position.x;
    const dz = portcullis.z - bossMonster.mesh.position.z;
    bossMonster.mesh.rotation.y = Math.atan2(dx, dz);
  }

  // Schedule roar, music swell, and crimson boss title card
  let roarPulseTime = -1;
  const timers = [];

  timers.push(setTimeout(() => {
    roarPulseTime = performance.now();
    playSoundByUrl(asset('/sounds/boss/ogre-boss-roar.mp3'), 0.92, 0.96);
    if (zoneMusicUrl) {
      setZoneMusic(asset(zoneMusicUrl));
    }
    // Re-surge the crimson spill light on the roar
    for (const entry of _bossGateLights) {
      entry.surge = entry.isSpill ? 5.2 : 2.2;
    }
    // Trigger a fierce ogre attack/roar animation if available
    if (bossMonster && bossMonster.alive && bossMonster.attackAction && bossMonster.mixer) {
      try {
        bossMonster.attackAction.reset();
        bossMonster.attackAction.setLoop(THREE.LoopOnce, 1);
        bossMonster.attackAction.clampWhenFinished = false;
        bossMonster.attackAction.play();
      } catch (e) { /* ignore */ }
    }
  }, 1650));

  timers.push(setTimeout(() => {
    showBossBanner({
      eyebrow,
      title,
      subtitle,
      soundUrl: '/sounds/boss/boss-banner-sting.mp3',
      durationMs: 4400,
    });
  }, 2100));

  // Camera choreography: smooth yaw turn to face North + rumble synced to gate & roar
  if (camera) {
    const basePos = camera.position.clone();
    const startYaw = camera.rotation.y;
    const targetYaw = FACING_ANGLES[targetFacing] ?? 0;
    const yawDelta = _shortestAngleDelta(startYaw, targetYaw);
    player.facing = targetFacing;

    const seqStart = performance.now();
    const totalDur = 4.1;
    const smoothstep = (x) => x * x * (3 - 2 * x);

    const step = (now) => {
      const elapsed = (now - seqStart) / 1000;
      if (elapsed >= totalDur) {
        camera.position.copy(basePos);
        camera.rotation.order = 'YXZ';
        camera.rotation.set(0, targetYaw, 0);
        vignette.classList.remove('brv-active');
        _revealActive = false;
        setPlayerFrozen(false);
        if (onComplete) onComplete();
        return;
      }

      // Smooth turn to face the portcullis over the first 0.75s
      const turnT = smoothstep(Math.min(1, elapsed / 0.75));
      const yaw = startYaw + yawDelta * turnT;

      // Subtle upward pitch glance toward the towering archway & skull crest, settling back
      const glance = Math.sin(Math.min(1, elapsed / 3.4) * Math.PI) * 0.045;

      // Continuous low winch rumble + sharp jolt on the ogre roar
      const winchEnv = Math.sin(Math.min(1, elapsed / 3.8) * Math.PI);
      let roarEnv = 0;
      if (roarPulseTime > 0) {
        const sinceRoar = (now - roarPulseTime) / 1000;
        if (sinceRoar >= 0 && sinceRoar < 1.1) {
          roarEnv = Math.pow(1 - sinceRoar / 1.1, 1.5);
        }
      }

      const amp = 0.008 * winchEnv + 0.026 * roarEnv;
      const shakeX = Math.sin(elapsed * 58) * amp;
      const shakeY = Math.cos(elapsed * 49) * amp * 1.25;
      const shakeRoll = Math.sin(elapsed * 41) * (0.004 * winchEnv + 0.016 * roarEnv);

      camera.position.set(basePos.x + shakeX, basePos.y + shakeY, basePos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(glance, yaw, shakeRoll);

      requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
  } else {
    timers.push(setTimeout(() => {
      vignette.classList.remove('brv-active');
      _revealActive = false;
      setPlayerFrozen(false);
      if (onComplete) onComplete();
    }, 4100));
  }
}

/**
 * Slams the boss portcullis violently shut behind the player when they cross
 * into the boss chamber while the boss is still alive.
 */
export function playBossGateSlam({ camera, tweenGroup, portcullis, subtitle = 'The iron gate crashes shut behind you!' } = {}) {
  if (!portcullis || !portcullis.isOpen) return;
  portcullis.isOpen = false;

  if (dungeonMap[portcullis.gridRow]) {
    dungeonMap[portcullis.gridRow][portcullis.gridCol] = CELL_PORTCULLIS;
  }

  playSoundByUrl(asset('/sounds/boss/boss-gate-slam.mp3'), 0.9, 1.0);
  showNpcSubtitle('Boss Chamber Sealed', subtitle, 3600);

  const gatePos = new THREE.Vector3(portcullis.x, 0, portcullis.z);

  if (portcullis.mesh && tweenGroup) {
    new Tween(portcullis.mesh.position, tweenGroup)
      .to({ y: 1.1 }, 420)
      .easing(Easing.Cubic.In)
      .onComplete(() => {
        createBossGateSlamDust(gatePos);
        _playQuickCameraThud(camera, 0.55);
      })
      .start();
  } else {
    createBossGateSlamDust(gatePos);
    _playQuickCameraThud(camera, 0.55);
  }
}

function _playQuickCameraThud(camera, durationSec = 0.55) {
  if (!camera || _revealActive) return;
  const start = performance.now();
  const baseY = camera.position.y;
  const step = (now) => {
    const elapsed = (now - start) / 1000;
    if (elapsed >= durationSec) {
      camera.rotation.z = 0;
      return;
    }
    const env = Math.pow(1 - elapsed / durationSec, 1.8);
    camera.position.y = baseY + Math.cos(elapsed * 62) * 0.022 * env;
    camera.rotation.z = Math.sin(elapsed * 52) * 0.014 * env;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Automatically raises the sealed boss portcullis back open when the boss dies
 * and calms the crimson braziers to warm embers.
 */
export function unlockBossGateOnVictory({ tweenGroup, portcullis, bossName = 'The Ogre' } = {}) {
  calmBossGateLights();
  if (!portcullis || portcullis.isOpen) return;

  portcullis.isOpen = true;
  playSoundByUrl(asset('/sounds/boss/boss-gate-grind.mp3'), 0.65, 1.05);
  createBossGateDust(new THREE.Vector3(portcullis.x, 0, portcullis.z), 2200);
  showNpcSubtitle('Victory', `${bossName} has fallen — the iron gate rises once more.`, 4500);

  if (portcullis.mesh && tweenGroup) {
    new Tween(portcullis.mesh.position, tweenGroup)
      .to({ y: 3.3 }, 2800)
      .easing(Easing.Quadratic.InOut)
      .onComplete(() => {
        if (dungeonMap[portcullis.gridRow]) {
          dungeonMap[portcullis.gridRow][portcullis.gridCol] = CELL_FLOOR;
        }
      })
      .start();
  } else if (dungeonMap[portcullis.gridRow]) {
    dungeonMap[portcullis.gridRow][portcullis.gridCol] = CELL_FLOOR;
  }
}
