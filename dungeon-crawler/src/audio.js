// ─────────────────────────────────────────────────────────────────────────────
//  AUDIO ENGINE
//
//  Exported functions:
//    playActionSound(action)  — plays the sound matching 'swipe' | 'bash' | 'shoot'
// ─────────────────────────────────────────────────────────────────────────────

import { asset } from './assets.js';
import { getItemDef, isJewelry } from './items.js';
import { showNpcSubtitleForAudio, hideNpcSubtitle } from './npc-subtitle.js';
import { getWeaponSkillTheme } from './weapon-skill-meta.js';

export function prefetchActionSounds() {
  prefetchBuffer(asset('/sounds/actions/swipe.mp3'));
  prefetchBuffer(asset('/sounds/actions/bash.mp3'));
  prefetchBuffer(asset('/sounds/actions/shoot.mp3'));
  for (const url of _SHIELD_BLOCK_SOUNDS) {
    prefetchBuffer(asset(url));
  }
  prefetchBuffer(asset('/sounds/crit1.mp3'));
  prefetchBuffer(asset('/sounds/actions/jewelary.mp3'));
  // Pre-warm weapon-skill signature SFX so first right-click has zero decode lag
  prefetchBuffer(asset('/sounds/attacks/weapon-skill.mp3'));
  prefetchBuffer(asset('/sounds/elements/fireball.mp3'));
  prefetchBuffer(asset('/sounds/elements/ice-attack.mp3'));
  prefetchBuffer(asset('/sounds/elements/lightening.mp3'));
  prefetchBuffer(asset('/sounds/elements/water.mp3'));
  prefetchBuffer(asset('/sounds/elements/dark.mp3'));
  prefetchBuffer(asset('/sounds/actions/inferno.mp3'));
  prefetchBuffer(asset('/sounds/actions/skills/holy.mp3'));
  prefetchBuffer(asset('/sounds/actions/skills/render.mp3'));
  prefetchBuffer(asset('/sounds/actions/skills/haste.mp3'));
  prefetchBuffer(asset('/sounds/actions/skills/berserk.mp3'));
  prefetchBuffer(asset('/sounds/prop-hit-ice.mp3'));
  prefetchBuffer(asset('/sounds/slime-pop.mp3'));
  prefetchBuffer(asset('/sounds/items/essence.mp3'));
  prefetchBuffer(asset('/sounds/items/crystal.mp3'));
  prefetchBuffer(asset('/sounds/actions/poison-tick.mp3'));
}

let audioCtx = null;
function _readSavedVol(key, fallback = 1) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const n = parseFloat(raw);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
  } catch (_) {
    return fallback;
  }
}

let _musicMasterVol = _readSavedVol('musicVolume', 1);
let _sfxMasterVol   = _readSavedVol('sfxVolume', 1);
let _musicBus = null;
let _sfxBus   = null;
let _voiceDuckFactor = 1;

function getCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function _getMusicBus() {
  const ctx = getCtx();
  if (!_musicBus) {
    _musicBus = ctx.createGain();
    _musicBus.gain.value = _musicMasterVol * _musicDuckFactor * _voiceDuckFactor;
    _musicBus.connect(ctx.destination);
  }
  return _musicBus;
}

function _getSfxBus() {
  const ctx = getCtx();
  if (!_sfxBus) {
    _sfxBus = ctx.createGain();
    _sfxBus.gain.value = _sfxMasterVol;
    _sfxBus.connect(ctx.destination);
  }
  return _sfxBus;
}

function _rampMusicBus(fadeSec = 0.4) {
  if (!_musicBus) return;
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    const target = _musicMasterVol * _musicDuckFactor * _voiceDuckFactor;
    _musicBus.gain.cancelScheduledValues(now);
    _musicBus.gain.setValueAtTime(_musicBus.gain.value, now);
    _musicBus.gain.linearRampToValueAtTime(target, now + Math.max(0.02, fadeSec));
  } catch (_) {}
}

export function getMusicVolume() { return _musicMasterVol; }
export function getSfxVolume()   { return _sfxMasterVol; }

export function setMusicVolume(val) {
  _musicMasterVol = Math.min(1, Math.max(0, Number(val) || 0));
  try { localStorage.setItem('musicVolume', String(_musicMasterVol)); } catch (_) {}
  _rampMusicBus(0.08);
}

export function setSfxVolume(val) {
  _sfxMasterVol = Math.min(1, Math.max(0, Number(val) || 0));
  try { localStorage.setItem('sfxVolume', String(_sfxMasterVol)); } catch (_) {}
  if (_sfxBus) {
    try {
      const ctx = getCtx();
      _sfxBus.gain.setValueAtTime(_sfxMasterVol, ctx.currentTime);
    } catch (_) {}
  }
}

function _setVoiceDucking(ducked) {
  _voiceDuckFactor = ducked ? 0.28 : 1;
  _rampMusicBus(ducked ? 0.35 : 0.7);
}

const SOUND_MAP = {
  // Add an 'offset' value (in seconds) to skip silence at the very start of the file.
  swipe: { url: asset('/sounds/actions/swipe.mp3'), offset: 0.05 },
  bash: { url: asset('/sounds/actions/bash.mp3'), offset: 0.05 },
  shoot: { url: asset('/sounds/actions/shoot.mp3'), offset: 0.05 },
  punch: { url: asset('/sounds/actions/bash.mp3'), offset: 0.05 },
  fireball: { url: asset('/sounds/actions/fireball.mp3'), offset: 0.0 },
  frostbolt: { url: asset('/sounds/elements/ice-attack.mp3'), offset: 0.0 },
  waterbolt: { url: asset('/sounds/elements/water.mp3'), offset: 0.0 },
  lightningbolt: { url: asset('/sounds/elements/lightening.mp3'), offset: 0.0 },
  holybolt: { url: asset('/sounds/actions/skills/holy.mp3'), offset: 0.0 },
  darkbolt: { url: asset('/sounds/elements/dark.mp3'), offset: 0.0 },
  banishment: { url: asset('/sounds/banishment.mp3'), offset: 0.0 },
  incinerate: { url: asset('/sounds/actions/inferno.mp3'), offset: 0.0 },
  'shield-bash': { url: asset('/sounds/actions/bash.mp3'), offset: 0.05 },
  death: { url: asset('/sounds/actions/monster-killed-1.mp3'), offset: 0.0 },
  hit: { url: asset('/sounds/actions/hit.mp3'), offset: 0.0 },
  'gold-coins': { url: asset('/sounds/items/gold-coins.mp3'), offset: 0.0 },
  'shield-block': { url: asset('/sounds/actions/shield-block.mp3'), offset: 0.0 },
  encumbered: { url: asset('/sounds/actions/encumbered.mp3'), offset: 0.0 },
  overloaded: { url: asset('/sounds/actions/encumbered.mp3'), offset: 0.0 },
  'set-bonus': { url: asset('/sounds/actions/set-bonus.mp3'), offset: 0.0 },
};

const ITEM_SOUNDS = {
  'Gold Coins': asset('/sounds/items/gold-coins.mp3'),
  'potion': asset('/sounds/items/alchemy-bubbles.mp3'),
  'scroll': asset('/sounds/items/scroll.mp3'),
  'tome': asset('/sounds/book.mp3'),
  'Torch': asset('/sounds/items/burn.mp3'),
  'Red Crystal': asset('/sounds/items/crystal.mp3'),
  'Blue Crystal': asset('/sounds/items/crystal.mp3'),
  'Ancient Tree Sap': asset('/sounds/items/ancient-sap.mp3'),
  'Ancient Bog Core': asset('/sounds/items/ancient-sap.mp3'),
  'Ancient Demon Blood': asset('/sounds/items/ancient-sap.mp3'),
  'spell-assigned': asset('/sounds/actions/spell-assinged.mp3'),
  'berry': asset('/sounds/actions/inventory-item.mp3'),
  'fungus': asset('/sounds/actions/fungus.mp3'),
  'essence': asset('/sounds/items/essence.mp3'),
  'Mummified Hand': asset('/sounds/items/mummy-hand.mp3'),
  'relic': asset('/sounds/items/relic.mp3'),
  'cloth': asset('/sounds/items/cloth.mp3'),
  'leather': asset('/sounds/items/leather.mp3'),
  'metal-armour': asset('/sounds/items/metal-armour.mp3'),
  'weapon-blade': asset('/sounds/items/weapon-blade.mp3'),
  'weapon-blunt': asset('/sounds/items/weapon-blunt.mp3'),
  'wood-bow': asset('/sounds/items/wood-bow.mp3'),
  'shield': asset('/sounds/items/shield.mp3'),
  'ammo': asset('/sounds/items/ammo.mp3'),
  'key': asset('/sounds/items/key.mp3'),
  'stone-ore': asset('/sounds/items/stone-ore.mp3'),
  'organic-loot': asset('/sounds/items/organic-loot.mp3'),
};

const bufferCache = new Map();

// Raw-bytes cache — allows pre-fetching before AudioContext exists.
const rawCache = new Map();

/**
 * Pre-fetch an audio file as raw bytes (no AudioContext needed).
 * Safe to call before any user interaction.
 * Returns a Promise that resolves when the download is complete.
 */
export function prefetchBuffer(url) {
  if (rawCache.has(url)) return rawCache.get(url);
  const p = fetch(url).then(r => r.arrayBuffer()).catch(() => null);
  rawCache.set(url, p);
  return p;
}

const _decodeInFlight = new Map();
async function getBuffer(url) {
  if (bufferCache.has(url)) return bufferCache.get(url);
  if (_decodeInFlight.has(url)) return _decodeInFlight.get(url);
  const promise = (async () => {
    try {
      // Use pre-fetched bytes if available, otherwise fetch now
      const arrayBuffer = rawCache.has(url)
        ? await rawCache.get(url)
        : await fetch(url).then(r => r.arrayBuffer());
      if (!arrayBuffer) return null;
      const audioBuffer = await getCtx().decodeAudioData(arrayBuffer);
      bufferCache.set(url, audioBuffer);
      return audioBuffer;
    } catch (err) {
      console.warn('[audio] Failed to load:', url, err);
      return null;
    } finally {
      _decodeInFlight.delete(url);
    }
  })();
  _decodeInFlight.set(url, promise);
  return promise;
}

/**
 * Play the sound for a given attack type.
 * @param {string|null} attackType — 'swipe' | 'bash' | 'shoot' | 'punch' | null
 */
export async function playActionSound(attackType) {
  if (!attackType) return;
  const def = SOUND_MAP[attackType];
  if (!def) return;

  const buffer = await getBuffer(def.url);
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (attackType === 'swipe' || attackType === 'bash' || attackType === 'punch' || attackType === 'shoot' || attackType === 'shield-bash') {
      source.playbackRate.value = 0.92 + Math.random() * 0.16;
    }

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.6; // Default Volume

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    // Play the sound!
    // The second parameter is the `offset` in seconds to start playing from.
    source.start(0, def.offset || 0);
  } catch (err) {
    console.warn('[audio] playActionSound failed:', err);
  }
}


/**
 * Play a critical-hit version of the attack sound — same buffer but at 1.5× playback rate,
 * giving a sharper, punchier crack without needing a separate audio file.
 * Additionally, plays the dedicated crit1.mp3 success sound for non-ranged attacks.
 * @param {string|null} attackType — 'swipe' | 'bash' | 'shoot' | 'punch' | 'fireball' | null
 */
export async function playCritSound(attackType) {
  const def = SOUND_MAP[attackType] ?? SOUND_MAP.swipe;
  const buffer = await getBuffer(def.url);
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 1.5; // Pitch up for the sharper crit impact

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.85; // Slightly louder than the normal 0.6

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0, def.offset || 0);

    // Also play the dedicated crit1 sound for non-ranged attacks.
    // The user suspects bows/crossbows might already have a crit sound;
    // they play a pitched-up 'shoot' sound, so we leave them as-is.
    if (attackType !== 'shoot') {
      const critBuffer = await getBuffer(asset('/sounds/crit1.mp3'));
      if (critBuffer) {
        const critSource = ctx.createBufferSource();
        critSource.buffer = critBuffer;
        const critGain = ctx.createGain();
        critGain.gain.value = 0.8;
        critSource.connect(critGain);
        critGain.connect(_getSfxBus());
        critSource.start(0);
      }
    }
  } catch (err) {
    console.warn('[audio] playCritSound failed:', err);
  }
}

export async function playHealSound() {
  const buffer = await getBuffer(asset('/sounds/actions/life-crystal.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playHealSound failed:', err);
  }
}

export async function playPortalSound() {
  const buffer = await getBuffer(asset('/sounds/actions/portal.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playPortalSound failed:', err);
  }
}

export async function playFloorPortalSound() {
  const buffer = await getBuffer(asset('/sounds/actions/floor-portal.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playFloorPortalSound failed:', err);
  }
}

let _portalIdleAudio = null;
export function setPortalIdleLoop(on) {
  if (on) {
    if (_portalIdleAudio) return;
    _portalIdleAudio = new Audio(asset('/sounds/portal-idle.mp3'));
    _portalIdleAudio.loop = true;
    _portalIdleAudio.volume = 0.5;
    _portalIdleAudio.play().catch(() => {});
  } else {
    if (!_portalIdleAudio) return;
    try { _portalIdleAudio.pause(); } catch {}
    _portalIdleAudio = null;
  }
}

export async function playKeyLockSound() {
  const buffer = await getBuffer(asset('/sounds/actions/key-lock.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playKeyLockSound failed:', err);
  }
}

export async function playGateOpeningSound() {
  const buffer = await getBuffer(asset('/sounds/actions/gate-opening.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playGateOpeningSound failed:', err);
  }
}

export async function playHitSound() {
  const buffer = await getBuffer(asset('/sounds/actions/hit.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.92 + Math.random() * 0.16;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.7;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playHitSound failed:', err);
  }
}

export async function playPartyHitSound() {
  const buffer = await getBuffer(asset('/sounds/actions/party-hit.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    // Ensure the context is running — resume() is a no-op if already running.
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.92 + Math.random() * 0.16;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.85; // Slightly louder to be audible over arena music

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playPartyHitSound failed:', err);
  }
}

export async function playPoisonDamageSound() {
  const buffer = await getBuffer(asset('/sounds/actions/poison-tick.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.94 + Math.random() * 0.12;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.4;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playPoisonDamageSound failed:', err);
  }
}

export function playMissSound(volume = 0.18) {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    const dur = 0.11;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950 + Math.random() * 180, now);
    filter.frequency.exponentialRampToValueAtTime(380, now + dur);
    filter.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(_getSfxBus());
    src.start(now);
  } catch (_) {}
}

/** Soft crystalline two-note chime when entering party-member spell targeting mode. */
export function playSpellTargetReadySound(volume = 0.14) {
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const notes = [659.25, 987.77]; // E5 -> B5 airy fifth
    notes.forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * (i === 0 ? 0.75 : 1.0), t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

      const ovGain = ctx.createGain();
      ovGain.gain.setValueAtTime(0.22, t);

      osc.connect(gain);
      overtone.connect(ovGain);
      ovGain.connect(gain);
      gain.connect(_getSfxBus());

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.26);
      overtone.stop(t + 0.26);
    });
  } catch (_) {}
}

/** Quiet glassy tick when hovering a valid party card in targeting mode. */
export function playSpellTargetHoverSound(volume = 0.065) {
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(_getSfxBus());
    osc.start(now);
    osc.stop(now + 0.07);
  } catch (_) {}
}

/** Soft descending fizzle when cancelling party-member spell targeting mode. */
export function playSpellTargetCancelSound(volume = 0.1) {
  try {
    const ctx = getCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(460, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.13);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(_getSfxBus());
    osc.start(now);
    osc.stop(now + 0.15);
  } catch (_) {}
}

const _SHIELD_BLOCK_SOUNDS = [
  '/sounds/actions/shield-block.mp3',
];

export async function playShieldBlockSound(delaySec = 0) {
  const url = _SHIELD_BLOCK_SOUNDS[Math.floor(Math.random() * _SHIELD_BLOCK_SOUNDS.length)];
  const ctx = getCtx();
  const targetTime = ctx.currentTime + Math.max(0, delaySec);
  const buffer = await getBuffer(asset(url));
  if (!buffer) return;

  try {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.93 + Math.random() * 0.14;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(Math.max(ctx.currentTime, targetTime));
  } catch (err) {
    console.warn('[audio] playShieldBlockSound failed:', err);
  }
}

export async function playGoldSound() {
  const buffer = await getBuffer(asset('/sounds/items/gold-coins.mp3'));
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    source.start(0);
  } catch (err) {
    console.warn('[audio] playGoldSound failed:', err);
  }
}

/**
 * Synthesizes a dry, clattering bone sound.
 */
export async function playBoneSound() {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;

    // Series of quick, short white-noise-like bursts with filtered pitch
    for (let i = 0; i < 5; i++) {
      const startTime = now + (i * 0.05);
      const duration = 0.03 + Math.random() * 0.04;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'square';
      osc.frequency.setValueAtTime(100 + Math.random() * 400, startTime);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(800 + Math.random() * 1200, startTime);
      filter.Q.value = 5;

      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(0.1, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(_getSfxBus());

      osc.start(startTime);
      osc.stop(startTime + duration);
    }
  } catch (err) {
    console.warn('[audio] playBoneSound failed:', err);
  }
}

/**
 * Helper to create a short filtered white-noise burst for synthesized SFX.
 */
function _playNoiseBurst(ctx, startTime, duration, filterFreq, filterQ, peakGain, filterType = 'bandpass') {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(filterFreq, startTime);
  filter.Q.value = filterQ;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.015, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(_getSfxBus());

  src.start(startTime);
  src.stop(startTime + duration);
}

/**
 * Plays a corpse-looting sound effect tailored to the monster's corpse type.
 */
export async function playCorpseSound(corpseType = 'bone') {
  try {
    switch (corpseType) {
      case 'slime':
        return playSoundByUrl('/sounds/slime-pop.mp3', 0.42, 0.92 + Math.random() * 0.16);

      case 'ice':
        return playSoundByUrl('/sounds/prop-hit-ice.mp3', 0.38, 1.08 + Math.random() * 0.18);

      case 'ice_fungal':
        return playSoundByUrl('/sounds/prop-hit-ice.mp3', 0.32, 1.15 + Math.random() * 0.15);

      case 'iron':
        return playSoundByUrl('/sounds/prop-hit-metal.mp3', 0.36, 0.88 + Math.random() * 0.18);

      case 'ancient':
        return playSoundByUrl('/sounds/prop-hit-wood.mp3', 0.42, 0.85 + Math.random() * 0.18);

      case 'fungal':
        return playSoundByUrl('/sounds/fungus-pod-smash.mp3', 0.32, 1.05 + Math.random() * 0.18);

      case 'greenskin': {
        // Lighter, faster small bone rattle + crisp rusty metal scrap chink
        const ctx = getCtx();
        const now = ctx.currentTime;
        for (let i = 0; i < 4; i++) {
          const startTime = now + i * 0.04;
          const duration = 0.025 + Math.random() * 0.025;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(220 + Math.random() * 420, startTime);
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1400 + Math.random() * 1000, startTime);
          filter.Q.value = 6;
          gain.gain.setValueAtTime(0.0001, startTime);
          gain.gain.linearRampToValueAtTime(0.085, startTime + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(_getSfxBus());
          osc.start(startTime);
          osc.stop(startTime + duration);
        }
        // Subtle metallic shiv chink
        const clink = ctx.createOscillator();
        const clinkGain = ctx.createGain();
        clink.type = 'triangle';
        clink.frequency.setValueAtTime(2600 + Math.random() * 600, now + 0.05);
        clinkGain.gain.setValueAtTime(0.0001, now + 0.05);
        clinkGain.gain.linearRampToValueAtTime(0.06, now + 0.055);
        clinkGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        clink.connect(clinkGain);
        clinkGain.connect(_getSfxBus());
        clink.start(now + 0.05);
        clink.stop(now + 0.16);
        return;
      }

      case 'giant': {
        // Deep, heavy, hollow clatter of massive bones
        const ctx = getCtx();
        const now = ctx.currentTime;
        for (let i = 0; i < 4; i++) {
          const startTime = now + i * 0.075;
          const duration = 0.065 + Math.random() * 0.035;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(55 + Math.random() * 110, startTime);
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(320 + Math.random() * 380, startTime);
          filter.Q.value = 3.5;
          gain.gain.setValueAtTime(0.0001, startTime);
          gain.gain.linearRampToValueAtTime(0.14, startTime + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(_getSfxBus());
          osc.start(startTime);
          osc.stop(startTime + duration);
        }
        return;
      }

      case 'fire': {
        // Crackling ember pops + soft sizzle
        const ctx = getCtx();
        const now = ctx.currentTime;
        _playNoiseBurst(ctx, now, 0.24, 1600, 1.5, 0.055, 'highpass');
        for (let i = 0; i < 6; i++) {
          const t = now + i * 0.035 + Math.random() * 0.015;
          _playNoiseBurst(ctx, t, 0.02 + Math.random() * 0.015, 2200 + Math.random() * 2400, 6, 0.11);
        }
        return;
      }

      case 'demon': {
        // Deep charred ash/obsidian crunch + hellfire cinder crackle
        const ctx = getCtx();
        const now = ctx.currentTime;
        for (let i = 0; i < 3; i++) {
          const t = now + i * 0.065;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(65 + Math.random() * 70, t);
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(380 + Math.random() * 320, t);
          filter.Q.value = 4;
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(_getSfxBus());
          osc.start(t);
          osc.stop(t + 0.07);
        }
        for (let i = 0; i < 4; i++) {
          const t = now + 0.03 + i * 0.045;
          _playNoiseBurst(ctx, t, 0.025, 2400 + Math.random() * 1800, 5, 0.085);
        }
        return;
      }

      case 'aquatic': {
        // Wet splashy rustle + muted wet bone clacks
        const ctx = getCtx();
        const now = ctx.currentTime;
        _playNoiseBurst(ctx, now, 0.22, 900, 2.0, 0.09);
        _playNoiseBurst(ctx, now + 0.07, 0.16, 1400, 2.5, 0.07);
        for (let i = 0; i < 3; i++) {
          const t = now + 0.04 + i * 0.055;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(160 + Math.random() * 180, t);
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(650 + Math.random() * 450, t);
          filter.Q.value = 4;
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.08, t + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(_getSfxBus());
          osc.start(t);
          osc.stop(t + 0.045);
        }
        return;
      }

      case 'avian': {
        // Soft airy feather rustle + delicate hollow bone ticks
        const ctx = getCtx();
        const now = ctx.currentTime;
        _playNoiseBurst(ctx, now, 0.14, 1800, 2.2, 0.065);
        _playNoiseBurst(ctx, now + 0.08, 0.14, 2400, 2.5, 0.05);
        for (let i = 0; i < 2; i++) {
          const t = now + 0.04 + i * 0.06;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.setValueAtTime(340 + Math.random() * 320, t);
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1800 + Math.random() * 900, t);
          filter.Q.value = 7;
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.055, t + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(_getSfxBus());
          osc.start(t);
          osc.stop(t + 0.028);
        }
        return;
      }

      case 'bone':
      default:
        return playBoneSound();
    }
  } catch (err) {
    console.warn(`[audio] playCorpseSound(${corpseType}) failed:`, err);
  }
}

let currentMusicIndex = 0;
const BASE_AMBIENT_TRACK = asset('/sounds/back1.mp3');
// Ambient playlists keyed by level number. Levels 0 and 1 share the subtle
// cavernous base drone (with quiet breathing gaps between plays); level 2+
// have their own dedicated track(s).
const MUSIC_TRACKS_BY_LEVEL = {
  0: [BASE_AMBIENT_TRACK],
  1: [BASE_AMBIENT_TRACK],
  2: [asset('/sounds/backing/level-2-start.mp3')],
  3: [asset('/sounds/backing/minotaur-level.mp3')],
  4: [asset('/sounds/backing/level4.mp3')],
};

// Per-track volume overrides — default for all tracks is 0.3
const TRACK_VOLUME = {
  [BASE_AMBIENT_TRACK]: 0.075,
  [asset('/sounds/backing/minotaur-level.mp3')]: 0.6,
  [asset('/sounds/backing/battle.mp3')]: 0.15,
  [asset('/sounds/backing/arena.mp3')]: 1.3,
};

// Optional low-pass roll-off (Hz) for base ambient beds so harsher mid/high
// sweeps sit recessed behind footsteps, voices, and procedural cave SFX.
const TRACK_LOWPASS_HZ = {
  [BASE_AMBIENT_TRACK]: 1400,
};

// Quiet breathing pause (seconds) between plays of the base ambient bed.
const BASE_AMBIENT_GAP_MIN_SEC = 35;
const BASE_AMBIENT_GAP_MAX_SEC = 60;

let _ambientLevel = 0;
const BATTLE_TRACK = asset('/sounds/backing/battle.mp3');
const ARENA_LEVEL = 99;

let musicSource = null;
let musicGainNode = null;
let _ambientGapTimer = null;
let _musicBaseGain = 0.3;
let _musicDuckFactor = 1;
let isCombatMusicPlaying = false;
let combatTimer = 0; // seconds

// ── Generation counter — increments every time intent changes. ──────────────
// A playTrack() call that started before the latest increment is stale and
// discards itself once its buffer resolves, preventing orphaned tracks.
let _musicGen = 0;

function _clearAmbientGapTimer() {
  if (_ambientGapTimer !== null) {
    clearTimeout(_ambientGapTimer);
    _ambientGapTimer = null;
  }
}

export async function startMusic() {
  if (musicSource || _ambientGapTimer !== null) return; // already playing or in breathing gap
  _playNextTrack();
}

/**
 * Switch the ambient music pool to match the given level.
 * Immediately interrupts the current ambient track and starts the new one.
 * Has no effect if combat music is playing (that will resolve naturally).
 * @param {number} level
 */
export function setAmbientLevel(level) {
  _ambientLevel = level;
  _zoneTrack = null;          // clear any room override when changing levels
  _zonePlaylist = null;
  _zonePlaylistIndex = 0;
  _zoneSilence = false;       // clear any room silence when changing levels
  currentMusicIndex = 0;

  // Level 3 and the Arena never play the generic combat track — switch to
  // ambient immediately even if combat music was playing.
  if (!isCombatMusicPlaying || _ambientLevel === 3 || _ambientLevel === ARENA_LEVEL) {
    if (isCombatMusicPlaying && (_ambientLevel === 3 || _ambientLevel === ARENA_LEVEL)) {
      isCombatMusicPlaying = false;
    }
    _musicGen++;
    _stopCurrent();
    _playNextTrack();
  }
}

/**
 * Override the ambient track with a specific URL (or array of URLs) for a room/zone.
 * Pass an array to rotate through tracks in order (playlist mode).
 * Pass null to leave the zone and revert to the level's normal ambient pool.
 * @param {string|string[]|null} urlOrArray
 */
let _zoneTrack = null;
let _zonePlaylist = null;
let _zonePlaylistIndex = 0;
let _zoneSilence = false;

/**
 * Silence all ambient/zone music for a specific room area.
 * Pass true to silence, false to restore normal playback.
 * Combat music is unaffected and will still play when combat starts.
 */
export function setZoneSilence(active) {
  if (_zoneSilence === active) return; // no change
  _zoneSilence = active;
  if (!isCombatMusicPlaying) {
    _musicGen++;
    _stopCurrent();
    if (!active) _playNextTrack();
  }
}

export function setZoneMusic(urlOrArray) {
  if (Array.isArray(urlOrArray)) {
    const key = urlOrArray.join('|');
    if (_zonePlaylist && _zonePlaylist.join('|') === key) return; // no change
    _zonePlaylist = urlOrArray;
    _zonePlaylistIndex = 0;
    _zoneTrack = null;
  } else {
    if (_zoneTrack === urlOrArray && !_zonePlaylist) return; // no change
    _zoneTrack = urlOrArray;
    _zonePlaylist = null;
    _zonePlaylistIndex = 0;
  }
  if (!isCombatMusicPlaying) {
    _musicGen++;
    _stopCurrent();
    _playNextTrack();
  }
}

/**
 * Call this when a combat event occurs (hit or attack).
 */
export function setInCombat(duration = 12.0) {
  combatTimer = Math.max(combatTimer, duration);
}

export function clearCombat() {
  combatTimer = 0;
}

const SKILL_SOUND_MAP = {
  'berserk': { url: asset('/sounds/actions/skills/berserk.mp3'), offset: 0.0 },
  'combust': { url: asset('/sounds/actions/fireball.mp3'), offset: 0.0 },
  'cure': { url: asset('/sounds/actions/skills/cure.mp3'), offset: 0.0 },
  'holy': { url: asset('/sounds/actions/skills/holy.mp3'), offset: 0.0 },
  'hunters-eye': { url: asset('/sounds/actions/skills/hunters-eye.mp3'), offset: 0.0 },
  'magic': { url: asset('/sounds/actions/skills/magic.mp3'), offset: 0.0 },
  'render': { url: asset('/sounds/actions/skills/render.mp3'), offset: 0.0 },
  'whirlwind': { url: asset('/sounds/actions/skills/haste.mp3'), offset: 0.0 },
  'war-dance': { url: asset('/skills/war-dance.mp3'), offset: 0.0 },
  'heal': { url: asset('/sounds/actions/life-crystal.mp3'), offset: 0.0 },
  'alchemy': { url: asset('/sounds/items/alchemy-bubbles.mp3'), offset: 0.0 },
  'double-attack': { url: asset('/skills/double-attack.mp3'), offset: 0.0 },
  'miners-light': { url: asset('/sounds/actions/skills/miners-light.mp3'), offset: 0.0 },
  'rampart': { url: asset('/sounds/actions/skills/rampart.mp3'), offset: 0.0 },
  'sleep': { url: asset('/sounds/sleep.mp3'), offset: 0.0 },
};

/**
 * Resolve the inventory/interaction sound URL for an item name & optional slot.
 * Exported for testing and reuse.
 * @param {string} itemName
 * @param {string} slot
 * @returns {string|null}
 */
export function getItemSoundUrl(itemName, slot = '') {
  if (!itemName) return null;
  const lowerName = itemName.toLowerCase();
  const def = getItemDef(itemName);
  const effectiveSlot = slot || def?.slot || '';

  // 1. Direct lookup (Gold Coins, Torch, Crystals, Ancient Sap/Core/Blood, Mummified Hand, etc.)
  if (ITEM_SOUNDS[itemName]) return ITEM_SOUNDS[itemName];

  // 2. Paper / parchment / scroll / schematics
  if (
    lowerName.includes('parchment') ||
    effectiveSlot === 'parchment' ||
    lowerName.includes('scroll') ||
    lowerName.includes('schematics')
  ) {
    return ITEM_SOUNDS['scroll'];
  }

  // 3. Mummified Hand (case-insensitive fallback)
  if (lowerName === 'mummified hand') {
    return ITEM_SOUNDS['Mummified Hand'];
  }

  // 4. Potions, elixirs, glass vials & nectars
  if (
    lowerName.includes('potion') ||
    lowerName.includes('elixir') ||
    lowerName.includes('vial') ||
    lowerName.includes('nectar') ||
    effectiveSlot === 'potion' ||
    def?.type === 'potion'
  ) {
    return ITEM_SOUNDS['potion'];
  }

  // 5. Books, tomes, manuals & spellbooks
  if (
    lowerName.includes('tome') ||
    lowerName.includes('manual') ||
    lowerName.includes('spellbook') ||
    def?.type === 'stance-tome' ||
    def?.type === 'trapper-manual' ||
    def?.isSpellBook
  ) {
    return ITEM_SOUNDS['tome'];
  }

  // 6. Berries & sugar
  if (itemName === 'Mana Berry' || itemName === 'Life Berry' || itemName === 'Fermented Sugar') {
    return ITEM_SOUNDS['berry'];
  }

  // 7. Mushrooms / fungus
  if (itemName === 'Ice Cap' || itemName === 'Rage Cap' || itemName === 'Rag Cap' || itemName === 'Mushroom Sprite') {
    return ITEM_SOUNDS['fungus'];
  }

  // 7b. Critter specimens
  if (
    itemName === 'Rat' ||
    itemName === 'Crypt Scarab' ||
    itemName === 'Cave Toad' ||
    itemName === 'Spiderling' ||
    itemName === 'Cinder Salamander' ||
    itemName === 'Frost Mite' ||
    itemName === 'Dungeon Bat'
  ) {
    return ITEM_SOUNDS['organic-loot'];
  }

  // 8. Essences
  if (lowerName.endsWith('essence')) {
    return ITEM_SOUNDS['essence'];
  }

  // 9. Jewelry & gemstones (rings, neck, precious gems)
  if (isJewelry(itemName) || lowerName === 'ruby' || lowerName === 'emerald' || lowerName === 'diamond') {
    return asset('/sounds/actions/jewelary.mp3');
  }

  // 10. Relics
  if (effectiveSlot === 'relic') {
    return ITEM_SOUNDS['relic'];
  }

  // 11. Crystalline items
  if (lowerName.includes('crystal') || lowerName.includes('aether-glass')) {
    return ITEM_SOUNDS['Red Crystal'];
  }

  // 12. Keys
  if (effectiveSlot === 'key' || lowerName.includes('key')) {
    return ITEM_SOUNDS['key'];
  }

  // 13. Ammo (arrows & bolts)
  if (effectiveSlot === 'ammo' || lowerName.includes('arrow') || lowerName.includes('bolt')) {
    return ITEM_SOUNDS['ammo'];
  }

  // 14. Shields (wood vs metal)
  if (lowerName.includes('shield') || lowerName.includes('buckler') || def?.weaponType === 'shield') {
    if (lowerName.includes('wood') || lowerName.includes('bramblewood')) {
      return ITEM_SOUNDS['wood-bow'];
    }
    return ITEM_SOUNDS['shield'];
  }

  // 15. Weapons (orbs, wooden staves/bows/clubs, blunt metal, blades)
  if (effectiveSlot === 'hand' || effectiveSlot === 'bothHands' || def?.type === 'weapon') {
    if (lowerName.includes('orb')) return ITEM_SOUNDS['stone-ore'];
    if (lowerName.includes('staff') || lowerName.includes('bow') || lowerName.includes('club')) {
      return ITEM_SOUNDS['wood-bow'];
    }
    if (lowerName.includes('mace') || lowerName.includes('hammer') || lowerName.includes('maul')) {
      return ITEM_SOUNDS['weapon-blunt'];
    }
    return ITEM_SOUNDS['weapon-blade'];
  }

  // 16. Armor & clothing slots
  const isArmorSlot = ['head', 'chest', 'hands', 'legs', 'feet', 'cloak', 'belt'].includes(effectiveSlot);
  if (isArmorSlot) {
    // Wooden armor (e.g. Heartwood Greaves)
    if (lowerName.includes('heartwood')) {
      return ITEM_SOUNDS['wood-bow'];
    }

    // Cloaks / drapes / pelts
    if (effectiveSlot === 'cloak') {
      if (lowerName.includes('chain') || lowerName.includes('plate')) {
        return ITEM_SOUNDS['metal-armour'];
      }
      if (
        lowerName.includes('scale') ||
        lowerName.includes('ogre') ||
        lowerName.includes('hide') ||
        lowerName.includes('pelt') ||
        lowerName.includes('bear')
      ) {
        return ITEM_SOUNDS['leather'];
      }
      return ITEM_SOUNDS['cloth'];
    }

    // Heavy / metal armour (plate, chain, iron, steel, heavy sets)
    if (
      lowerName.includes('plate') ||
      lowerName.includes('chain') ||
      lowerName.includes('iron') ||
      lowerName.includes('steel') ||
      lowerName.includes('cuirass') ||
      lowerName.includes('gauntlet') ||
      lowerName.includes('sabaton') ||
      lowerName.includes('greave') ||
      lowerName.includes('helm') ||
      lowerName.includes('crest of the caw') ||
      lowerName.includes('celestial vindicator') ||
      lowerName.includes('ironpeak') ||
      lowerName.includes('steel vanguard') ||
      lowerName.includes('storm-reaver') ||
      lowerName.includes('amethyst wardancer')
    ) {
      return ITEM_SOUNDS['metal-armour'];
    }

    // Leather, hide, fur, belts & boots
    if (
      effectiveSlot === 'belt' ||
      lowerName.includes('leather') ||
      lowerName.includes('hide') ||
      lowerName.includes('scale') ||
      lowerName.includes('crocodil') ||
      lowerName.includes('ogre') ||
      lowerName.includes('girdle') ||
      lowerName.includes('pyro palms') ||
      lowerName.includes('mountain stalker') ||
      lowerName.includes('sylvan elderwood') ||
      lowerName.includes("tracker's guise") ||
      lowerName.includes('savage fury') ||
      (lowerName.includes('boots') && !lowerName.includes("wizard's"))
    ) {
      return ITEM_SOUNDS['leather'];
    }

    // Cloth garments & robes
    return ITEM_SOUNDS['cloth'];
  }

  // 17. Loot & crafting materials
  if (lowerName.includes('iron ore') || lowerName.includes('lodestone')) {
    return ITEM_SOUNDS['stone-ore'];
  }
  if (lowerName.includes('heartwood') || lowerName.includes('club')) {
    return ITEM_SOUNDS['wood-bow'];
  }
  if (lowerName.includes('loin cloth') || lowerName.includes('cloth')) {
    return ITEM_SOUNDS['cloth'];
  }
  if (lowerName.includes('scale') || lowerName.includes('hide')) {
    return ITEM_SOUNDS['leather'];
  }
  if (
    lowerName.includes('head') ||
    lowerName.includes('talon') ||
    lowerName.includes('horn') ||
    lowerName.includes('flipper') ||
    lowerName.includes('eyes') ||
    lowerName.includes('slime')
  ) {
    return ITEM_SOUNDS['organic-loot'];
  }

  return null;
}

const ITEM_SOUND_VOLUME = {
  [ITEM_SOUNDS['metal-armour']]: 0.45,
  [ITEM_SOUNDS['shield']]: 0.45,
};

/**
 * Resolve the playback gain for a specific item sound.
 * @param {string} itemName
 * @param {string} slot
 * @returns {number}
 */
export function getItemSoundVolume(itemName, slot = '') {
  const url = getItemSoundUrl(itemName, slot);
  if (url && ITEM_SOUND_VOLUME[url] !== undefined) return ITEM_SOUND_VOLUME[url];
  const lowerName = (itemName || '').toLowerCase();
  const def = getItemDef(itemName);
  if (lowerName.includes('shield') || lowerName.includes('buckler') || def?.weaponType === 'shield') {
    return 0.45;
  }
  return 0.8;
}

/**
 * Play a sound for a specific item interaction.
 * @param {string} itemName
 * @param {string} slot - used to identify if it's a potion
 */
export async function playItemSound(itemName, slot = '') {
  const url = getItemSoundUrl(itemName, slot);
  if (!url) return;

  const buffer = await getBuffer(url);
  if (!buffer) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = getItemSoundVolume(itemName, slot);
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playItemSound failed:', err);
  }
}

/**
 * Play the alchemy bubbling sound.
 */
export async function playAlchemySound() {
  playSkillSound('alchemy', 0.8);
}

/**
 * Synthesizes a dull fizzle/sputter — played when a transmutation attempt
 * does not match any recipe (ingredients preserved, nothing produced).
 */
export async function playAlchemyFailSound() {
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;

    // Short burst of filtered noise that quickly dies out
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.07;

      const bufferSize = ctx.sampleRate * 0.12;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let j = 0; j < bufferSize; j++) data[j] = Math.random() * 2 - 1;

      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(300 + i * 80, t);
      filter.Q.value = 3;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(_getSfxBus());
      source.start(t);
      source.stop(t + 0.13);
    }
  } catch (err) {
    console.warn('[audio] playAlchemyFailSound failed:', err);
  }
}

/**
 * Play a skill or spell sound by its short name.
 * @param {string} name — key from SKILL_SOUND_MAP, e.g. 'holy', 'berserk', 'magic'
 * @param {number} [volume=0.7]
 */
export async function playSkillSound(name, volume = 0.7) {
  const def = SKILL_SOUND_MAP[name];
  if (!def) return;
  const buffer = await getBuffer(def.url);
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = volume;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0, def.offset);
  } catch (err) {
    console.warn('[audio] playSkillSound failed:', err);
  }
}

/**
 * Play the spell cabinet interaction sound.
 */
export async function playSpellCabinetSound() {
  const buffer = await getBuffer(asset('/sounds/items/scroll.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playSpellCabinetSound failed:', err);
  }
}

/**
 * Play the chest opening sound.
 */
export async function playChestOpenSound() {
  const buffer = await getBuffer(asset('/sounds/items/chest-open.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playChestOpenSound failed:', err);
  }
}

/**
 * Play the treasure pile opening sound (distinct from the chest sound).
 */
export async function playTreasurePileOpenSound() {
  const buffer = await getBuffer(asset('/sounds/actions/treasure-pile.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 1.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playTreasurePileOpenSound failed:', err);
  }
}

/**
 * Play the weapon rack interaction sound.
 */
export async function playWeaponRackSound() {
  const buffer = await getBuffer(asset('/sounds/items/weapon-rack.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playWeaponRackSound failed:', err);
  }
}

export async function playLevelUpSound() {
  const buffer = await getBuffer(asset('/sounds/actions/level-up1.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.9;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playLevelUpSound failed:', err);
  }
}

export async function playLevelUpConfirmSound() {
  const buffer = await getBuffer(asset('/sounds/actions/level-up2.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.9;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playLevelUpConfirmSound failed:', err);
  }
}

export async function playShopkeeperSound() {
  const buffer = await getBuffer(asset('/sounds/actions/shopkeeper.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.85;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playShopkeeperSound failed:', err);
  }
}

export async function playAnvilSound() {
  const buffer = await getBuffer(asset('/sounds/actions/anvil.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playAnvilSound failed:', err);
  }
}

export async function playCraftFailSound() {
  const buffer = await getBuffer(asset('/sounds/actions/craft-fail.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.85;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playCraftFailSound failed:', err);
  }
}

export async function playCraftHqSound() {
  const buffer = await getBuffer(asset('/sounds/actions/craft-hq.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.9;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playCraftHqSound failed:', err);
  }
}

export async function playSoundByUrl(url, volume = 0.8, playbackRate = 1) {
  const buffer = await getBuffer(asset(url));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    const gainNode = ctx.createGain();
    gainNode.gain.value = volume;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
    return source; // Return source so we can listen to onended
  } catch (err) {
    console.warn(`[audio] playSoundByUrl failed for ${url}:`, err);
  }
}

/**
 * Play a single audio layer with optional onset offset, duration cap, and
 * smooth fade-out tail so long elemental clips sound crisp and never drone.
 */
async function _playShapedLayer({
  url,
  volume = 0.75,
  playbackRate = 1,
  offset = 0,
  maxDuration = null,
  fadeOutSec = 0.25,
}) {
  const buffer = await getBuffer(asset(url));
  if (!buffer) return null;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;

    const gainNode = ctx.createGain();
    const now = ctx.currentTime;
    gainNode.gain.setValueAtTime(volume, now);

    source.connect(gainNode);
    gainNode.connect(_getSfxBus());

    const safeOffset = Math.max(0, Math.min(offset, Math.max(0, buffer.duration - 0.05)));
    source.start(now, safeOffset);

    if (maxDuration != null && maxDuration > 0) {
      const remainingBufSec = (buffer.duration - safeOffset) / Math.max(0.25, playbackRate);
      const effectiveDur = Math.min(maxDuration, remainingBufSec);
      if (effectiveDur > 0.05) {
        const fade = Math.min(fadeOutSec, effectiveDur * 0.55);
        const fadeStart = now + Math.max(0.01, effectiveDur - fade);
        gainNode.gain.setValueAtTime(volume, fadeStart);
        gainNode.gain.linearRampToValueAtTime(0.0001, now + effectiveDur);
        source.stop(now + effectiveDur + 0.02);
      }
    }
    return source;
  } catch (err) {
    console.warn(`[audio] _playShapedLayer failed for ${url}:`, err);
    return null;
  }
}

/**
 * Build the layered audio plan for one hit of a weapon skill.
 *
 * - Explicit `ws.sound` in item JSON always overrides archetype routing.
 * - Spell-based skills keep their native spell audio (played by playAction) and
 *   add a subtle crystalline channel shimmer on hit 0 only.
 * - Rider/physical skills route by weapon-skill archetype (Fire, Ice, Lightning,
 *   Water, Holy, Dark, Venom, Drain, Stun, Flurry, Precision, Physical) with
 *   measured onset offsets, trimmed tails, and pitch-escalating follow-up hits.
 *
 * @param {object|null} itemDef
 * @param {{ hitIndex?: number, totalHits?: number, isSpell?: boolean }} [opts]
 * @returns {Array<{ url: string, volume: number, playbackRate: number, offset: number, maxDuration: number|null, fadeOutSec: number }>}
 */
export function resolveWeaponSkillSoundPlan(itemDef, { hitIndex = 0, totalHits = 1, isSpell = false } = {}) {
  const ws = itemDef?.weaponSkill;
  if (!ws) return [];

  const stepRate = (base, step = 0.12) => Number((base * (1 + hitIndex * step)).toFixed(3));

  // 1. Explicit JSON override always wins.
  if (ws.sound) {
    return [{
      url: ws.sound,
      volume: hitIndex === 0 ? 0.8 : 0.65,
      playbackRate: stepRate(1.0, 0.11),
      offset: 0,
      maxDuration: null,
      fadeOutSec: 0.25,
    }];
  }

  // 2. Spell-based weapon skills keep their native spell sound (from playAction);
  //    add a light arcane shimmer on the initial cast only.
  if (isSpell || ws.spell) {
    if (hitIndex > 0) return [];
    return [{
      url: '/sounds/items/crystal.mp3',
      volume: 0.32,
      playbackRate: 1.24,
      offset: 0,
      maxDuration: 0.85,
      fadeOutSec: 0.30,
    }];
  }

  const theme = getWeaponSkillTheme(itemDef);
  const category = theme?.category ?? 'physical';
  const attackType = itemDef?.attackType ?? 'swipe';
  const isMulti = totalHits > 1 || (ws.hits ?? 1) > 1;

  // Follow-up hits in a multi-hit flurry play tighter, pitch-escalating accents
  // so 2-hit and 3-hit skills crescendo cleanly instead of stacking long tails.
  if (hitIndex > 0) {
    switch (category) {
      case 'fire':
        return [{ url: '/sounds/elements/fireball.mp3', volume: 0.56, playbackRate: stepRate(1.08, 0.13), offset: 0.13, maxDuration: 0.72, fadeOutSec: 0.24 }];
      case 'ice':
        return [{ url: '/sounds/prop-hit-ice.mp3', volume: 0.56, playbackRate: stepRate(1.08, 0.14), offset: 0, maxDuration: 0.65, fadeOutSec: 0.18 }];
      case 'lightning':
        return [{ url: '/sounds/elements/lightening.mp3', volume: 0.56, playbackRate: stepRate(1.12, 0.14), offset: 0.42, maxDuration: 0.65, fadeOutSec: 0.24 }];
      case 'water':
        return [{ url: '/sounds/elements/water.mp3', volume: 0.58, playbackRate: stepRate(1.06, 0.12), offset: 0.10, maxDuration: 0.72, fadeOutSec: 0.22 }];
      case 'holy':
        return [{ url: '/sounds/items/crystal.mp3', volume: 0.50, playbackRate: stepRate(1.12, 0.14), offset: 0, maxDuration: 0.70, fadeOutSec: 0.24 }];
      case 'dark':
        return [{ url: '/sounds/elements/dark.mp3', volume: 0.55, playbackRate: stepRate(1.12, 0.13), offset: 0.05, maxDuration: 0.68, fadeOutSec: 0.24 }];
      case 'poison':
        return [{ url: '/sounds/slime-pop.mp3', volume: 0.54, playbackRate: stepRate(0.96, 0.15), offset: 0, maxDuration: 0.62, fadeOutSec: 0.18 }];
      default:
        return [{ url: '/sounds/attacks/weapon-skill.mp3', volume: 0.58, playbackRate: stepRate(1.04, 0.14), offset: 0.12, maxDuration: 0.68, fadeOutSec: 0.20 }];
    }
  }

  // Primary (hit 0) signature audio per archetype.
  switch (category) {
    case 'fire':
      if (isMulti) {
        return [{ url: '/sounds/elements/fireball.mp3', volume: 0.74, playbackRate: 1.08, offset: 0.13, maxDuration: 1.15, fadeOutSec: 0.36 }];
      }
      return [{ url: '/sounds/actions/inferno.mp3', volume: 0.72, playbackRate: 1.08, offset: 0.10, maxDuration: 1.35, fadeOutSec: 0.40 }];

    case 'ice':
      return [
        { url: '/sounds/elements/ice-attack.mp3', volume: 0.68, playbackRate: 1.06, offset: 0.10, maxDuration: 1.25, fadeOutSec: 0.42 },
        { url: '/sounds/prop-hit-ice.mp3', volume: 0.52, playbackRate: 1.14, offset: 0, maxDuration: 0.65, fadeOutSec: 0.16 },
      ];

    case 'lightning':
      return [{ url: '/sounds/elements/lightening.mp3', volume: 0.76, playbackRate: 1.08, offset: 0.40, maxDuration: 1.25, fadeOutSec: 0.42 }];

    case 'water':
      return [{ url: '/sounds/elements/water.mp3', volume: 0.78, playbackRate: 1.0, offset: 0.09, maxDuration: 1.35, fadeOutSec: 0.35 }];

    case 'holy':
      return [{ url: '/sounds/actions/skills/holy.mp3', volume: 0.76, playbackRate: 1.04, offset: 0.10, maxDuration: 1.45, fadeOutSec: 0.42 }];

    case 'dark':
      return [{ url: '/sounds/elements/dark.mp3', volume: 0.74, playbackRate: 1.06, offset: 0.03, maxDuration: 1.35, fadeOutSec: 0.45 }];

    case 'poison':
      return [
        { url: '/sounds/slime-pop.mp3', volume: 0.66, playbackRate: 0.88, offset: 0, maxDuration: 0.90, fadeOutSec: 0.25 },
        { url: '/sounds/items/essence.mp3', volume: 0.54, playbackRate: 1.18, offset: 0, maxDuration: 0.75, fadeOutSec: 0.20 },
      ];

    case 'drain':
      return [
        { url: '/sounds/elements/dark.mp3', volume: 0.64, playbackRate: 1.22, offset: 0.03, maxDuration: 1.20, fadeOutSec: 0.40 },
        { url: '/sounds/items/essence.mp3', volume: 0.64, playbackRate: 0.78, offset: 0, maxDuration: 0.80, fadeOutSec: 0.25 },
      ];

    case 'stun':
      if (attackType === 'shield-bash') {
        return [
          { url: '/sounds/actions/shield-block1.mp3', volume: 0.74, playbackRate: 0.86, offset: 0, maxDuration: 1.05, fadeOutSec: 0.30 },
          { url: '/sounds/actions/skills/rampart.mp3', volume: 0.46, playbackRate: 1.10, offset: 0.05, maxDuration: 1.0, fadeOutSec: 0.35 },
        ];
      }
      return [{ url: '/sounds/actions/skills/render.mp3', volume: 0.72, playbackRate: 0.94, offset: 0, maxDuration: 1.15, fadeOutSec: 0.32 }];

    case 'flurry':
      if (attackType === 'bash') {
        return [{ url: '/sounds/actions/skills/berserk.mp3', volume: 0.66, playbackRate: 0.96, offset: 0.24, maxDuration: 1.05, fadeOutSec: 0.32 }];
      }
      if (ws.guaranteedCrit) {
        return [{ url: '/sounds/actions/skills/render.mp3', volume: 0.68, playbackRate: 1.06, offset: 0, maxDuration: 1.0, fadeOutSec: 0.30 }];
      }
      return [{ url: '/sounds/actions/skills/haste.mp3', volume: 0.68, playbackRate: 1.02, offset: 0.05, maxDuration: 0.95, fadeOutSec: 0.28 }];

    case 'precision':
      return [
        { url: '/sounds/crit1.mp3', volume: 0.74, playbackRate: 1.18, offset: 0.05, maxDuration: 1.10, fadeOutSec: 0.32 },
        { url: '/sounds/attacks/weapon-skill.mp3', volume: 0.44, playbackRate: 1.24, offset: 0.12, maxDuration: 0.75, fadeOutSec: 0.20 },
      ];

    default:
      return [{ url: '/sounds/attacks/weapon-skill.mp3', volume: 0.76, playbackRate: 1.0, offset: 0.12, maxDuration: 0.85, fadeOutSec: 0.22 }];
  }
}

/**
 * Play the archetype-matched audio layers for a weapon skill hit.
 */
export function playWeaponSkillSound(itemDef, opts = {}) {
  const layers = resolveWeaponSkillSoundPlan(itemDef, opts);
  for (const layer of layers) {
    _playShapedLayer(layer);
  }
}

// ── Quest / NPC speech audio ─────────────────────────────────────────────────
let _questAudioSource = null;
let _questAudioGain   = null;
let _questSpeechId    = 0;
let _questSpeechEndTime = 0;

// Active NPC dialogue tracking
let _activeNpcId  = null;
let _activeNpcRow = null;
let _activeNpcCol = null;

/**
 * Play NPC quest speech audio. Replaces any currently playing quest audio.
 * Returns the source so callers can attach onended.
 */
export async function playQuestAudio(url, volume = 0.8) {
  const currentSpeechId = ++_questSpeechId;

  // Stop any previous quest audio immediately
  if (_questAudioSource) {
    fadeOutQuestAudio(0.5);
    _questSpeechEndTime = Date.now() + 1000;
  }

  const delay = _questSpeechEndTime - Date.now();
  if (delay > 0) {
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  if (currentSpeechId !== _questSpeechId) return;

  const buffer = await getBuffer(asset(url));
  if (!buffer) return;
  if (currentSpeechId !== _questSpeechId) return;

  try {
    const ctx = getCtx();
    const source   = ctx.createBufferSource();
    source.buffer  = buffer;
    const gainNode = ctx.createGain();
    let finalVolume = volume;
    if (typeof url === 'string' && url.includes('stance-npc')) {
      finalVolume = Math.min(2.0, volume * 1.4);
    }
    gainNode.gain.value = finalVolume;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    _setVoiceDucking(true);
    source.addEventListener('ended', () => {
      if (_questAudioSource === source) {
        _questAudioSource = null;
        _questAudioGain   = null;
        _setVoiceDucking(false);
      }
    });
    source.start(0);
    _questAudioSource = source;
    _questAudioGain   = gainNode;
    return source;
  } catch (err) {
    console.warn(`[audio] playQuestAudio failed for ${url}:`, err);
  }
}

/**
 * Fade out and stop any currently playing quest audio.
 * @param {number} durationSec  Fade duration in seconds (default 0.6s)
 */
export function fadeOutQuestAudio(durationSec = 0.6) {
  _activeNpcId  = null;
  _activeNpcRow = null;
  _activeNpcCol = null;
  _setVoiceDucking(false);
  hideNpcSubtitle();
  if (!_questAudioSource || !_questAudioGain) return;
  const source   = _questAudioSource;
  const gainNode = _questAudioGain;
  _questAudioSource = null;
  _questAudioGain   = null;

  const ctx = getCtx();
  const now = ctx.currentTime;
  gainNode.gain.setValueAtTime(gainNode.gain.value, now);
  gainNode.gain.linearRampToValueAtTime(0, now + durationSec);
  try { source.stop(now + durationSec); } catch (_) {}
}

/**
 * Play NPC dialogue audio. If the same NPC is already speaking, the call is ignored
 * (prevents double-click audio stacking). If a different NPC is speaking, their audio
 * stops immediately and the new NPC's audio starts.
 */
export async function playNpcDialogue(row, col, url, volume = 0.8, onEnded = null) {
  const npcId = `${row},${col}`;
  if (npcId === _activeNpcId) return; // same NPC already talking — ignore

  // Stop any currently playing NPC audio immediately
  if (_questAudioSource) {
    fadeOutQuestAudio(0.3);
  }

  _activeNpcId  = npcId;
  _activeNpcRow = row;
  _activeNpcCol = col;
  const speechId = ++_questSpeechId;
  _questSpeechEndTime = 0;

  const buffer = await getBuffer(asset(url));
  if (!buffer) {
    if (_activeNpcId === npcId) { _activeNpcId = null; _activeNpcRow = null; _activeNpcCol = null; }
    return;
  }
  if (_questSpeechId !== speechId) return; // superseded

  try {
    const ctx = getCtx();
    const source   = ctx.createBufferSource();
    source.buffer  = buffer;
    const gainNode = ctx.createGain();
    let finalVolume = volume;
    if (typeof url === 'string' && url.includes('stance-npc')) {
      finalVolume = Math.min(2.0, volume * 1.4);
    }
    gainNode.gain.value = finalVolume;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    _setVoiceDucking(true);
    source.addEventListener('ended', () => {
      if (_questAudioSource === source) {
        _questAudioSource = null;
        _questAudioGain   = null;
        _activeNpcId  = null;
        _activeNpcRow = null;
        _activeNpcCol = null;
        _setVoiceDucking(false);
        hideNpcSubtitle();
      }
      if (onEnded) onEnded();
    });
    source.start(0);
    _questAudioSource = source;
    _questAudioGain   = gainNode;
    showNpcSubtitleForAudio(url, buffer.duration);
    return source;
  } catch (err) {
    console.warn(`[audio] playNpcDialogue failed for ${url}:`, err);
  }
}

/** Returns true if audio is currently playing for the NPC at (row, col). */
export function isNpcDialoguePlaying(row, col) {
  return `${row},${col}` === _activeNpcId;
}

/**
 * Call on each player move. Fades out NPC dialogue if the player has moved
 * farther than maxDist cells from the active NPC.
 */
export function checkNpcDialogueProximity(playerRow, playerCol, maxDist = 4) {
  if (_activeNpcRow === null || !_questAudioSource) return;
  const dist = Math.max(
    Math.abs(playerRow - _activeNpcRow),
    Math.abs(playerCol - _activeNpcCol)
  );
  if (dist > maxDist) {
    fadeOutQuestAudio(0.5);
  }
}

export async function playFallSequence() {
  playSoundByUrl(asset('/sounds/fall-scream.mp3'), 0.9);
  // Start the land/thud sound after 1 second of screaming
  setTimeout(() => {
    playSoundByUrl(asset('/sounds/fall-land.mp3'), 0.9);
  }, 1000);
}

export function isInCombat() {
  return combatTimer > 0;
}

export function updateAudio(dt) {
  combatTimer = Math.max(0, combatTimer - dt);

  const shouldBeInCombat = combatTimer > 0;

  // Level 3 (Minotaur level) and the Arena have their own atmospheric music
  // that should not be interrupted by the generic battle track.
  if (shouldBeInCombat && !isCombatMusicPlaying && _ambientLevel !== 3 && !window.arenaState?.active) {
    _switchToCombatMusic();
  } else if (!shouldBeInCombat && isCombatMusicPlaying) {
    _switchToNormalMusic();
  }
}

// ── Internal helpers ──────────────────────────────────────────────────────────

// Track playback offset per exploration track so music resumes where it left off after combat
const _trackResumeOffsets = new Map();
let _currentTrackUrl = null;
let _currentTrackStartedAt = 0;
let _currentTrackOffset = 0;
let _currentTrackDuration = 0;
let _currentTrackIsCombat = false;

function _stopCurrent(fadeSec = 0.75) {
  _clearAmbientGapTimer();
  if (!musicSource) return;
  const oldSource = musicSource;
  const oldGain = musicGainNode;
  musicSource = null;
  musicGainNode = null;

  // Save exploration track position so returning from combat resumes smoothly
  if (!_currentTrackIsCombat && _currentTrackUrl && _currentTrackDuration > 0) {
    try {
      const elapsed = Math.max(0, getCtx().currentTime - _currentTrackStartedAt);
      const pos = (_currentTrackOffset + elapsed) % _currentTrackDuration;
      _trackResumeOffsets.set(_currentTrackUrl, pos);
    } catch (_) {}
  }

  if (oldGain && fadeSec > 0) {
    try {
      const ctx = getCtx();
      const now = ctx.currentTime;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      oldSource.stop(now + fadeSec + 0.05);
      return;
    } catch (_) {}
  }
  try { oldSource.stop(); } catch (_) { }
}

function _switchToCombatMusic() {
  if (isCombatMusicPlaying) return;
  isCombatMusicPlaying = true;
  _musicGen++;                  // invalidate any pending normal-track load
  _stopCurrent();
  // Level 4 has its own combat track; Level 99 (Arena) plays the arena track
  let track;
  if (_ambientLevel === 4) track = asset('/sounds/backing/level4-combat.mp3');
  else if (_ambientLevel === ARENA_LEVEL) track = asset('/sounds/backing/arena.mp3');
  else track = BATTLE_TRACK;
  _playTrack(track, true, _musicGen);
}

function _switchToNormalMusic() {
  if (!isCombatMusicPlaying) return;
  isCombatMusicPlaying = false;
  _musicGen++;                  // invalidate any pending battle-track load
  _stopCurrent();
  _playNextTrack();
}

function _playNextTrack() {
  if (isCombatMusicPlaying) return;
  if (_zoneSilence) return; // room silence — stay quiet until cleared
  // Zone playlist: rotate through tracks without looping
  if (_zonePlaylist) {
    _playTrack(_zonePlaylist[_zonePlaylistIndex], false, _musicGen);
    return;
  }
  // Zone music takes priority over the level ambient pool
  if (_zoneTrack) {
    _playTrack(_zoneTrack, true, _musicGen);
    return;
  }
  const tracks = MUSIC_TRACKS_BY_LEVEL[_ambientLevel];
  if (!tracks) return;
  const gen = _musicGen;
  const url = tracks[currentMusicIndex % tracks.length];
  _playTrack(url, false, gen);
}

async function _playTrack(url, loop, gen) {
  const buffer = await getBuffer(url);
  if (!buffer) return;

  // Check if the intent has changed while the buffer was loading — if so, abort.
  if (gen !== _musicGen) return;

  const ctx = getCtx();
  // No user gesture yet (e.g. immediately after a save-load page reload) —
  // calling source.start() now schedules playback at ctx.currentTime=0 with
  // our offset, and when the context later auto-resumes the stale source
  // plays back out-of-phase against the gesture-handler's retry, producing
  // audible comb-filter distortion (most noticeable on level 4, which has a
  // non-zero offset). Bail out; the first-gesture handler in save.js will
  // re-fire setAmbientLevel once the context is running.
  if (ctx.state !== 'running') return;

  // Crossfade out whatever was playing (might have been set by a parallel call)
  _stopCurrent(0.75);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;

  const gainNode = ctx.createGain();
  _musicBaseGain = TRACK_VOLUME[url] ?? 0.3;
  const isBaseAmbient = url === BASE_AMBIENT_TRACK;
  const now = ctx.currentTime;
  const fadeInSec = isBaseAmbient ? 3.0 : 0.75;
  gainNode.gain.setValueAtTime(0.001, now);
  gainNode.gain.linearRampToValueAtTime(_musicBaseGain, now + fadeInSec);

  const lowpassHz = TRACK_LOWPASS_HZ[url];
  if (lowpassHz && typeof ctx.createBiquadFilter === 'function') {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpassHz, now);
    filter.Q.value = 0.7;
    source.connect(filter);
    filter.connect(gainNode);
  } else {
    source.connect(gainNode);
  }
  gainNode.connect(_getMusicBus());

  source.onended = () => {
    // Only advance to the next track if we are still the active generation
    if (gen !== _musicGen) return;
    if (musicSource === source) {
      musicSource = null;
      musicGainNode = null;
    }
    if (!isCombatMusicPlaying && !loop) {
      _trackResumeOffsets.delete(url);
      if (_zonePlaylist) {
        _zonePlaylistIndex = (_zonePlaylistIndex + 1) % _zonePlaylist.length;
        _playNextTrack();
        return;
      }
      const tracks = MUSIC_TRACKS_BY_LEVEL[_ambientLevel] ?? MUSIC_TRACKS_BY_LEVEL[1];
      currentMusicIndex = (currentMusicIndex + 1) % tracks.length;
      if (isBaseAmbient && !_zoneTrack && !_zoneSilence) {
        // Leave a quiet breathing gap so procedural cave SFX carry the room
        // before the base drone gently swells back in.
        const gapSec = BASE_AMBIENT_GAP_MIN_SEC
          + Math.random() * (BASE_AMBIENT_GAP_MAX_SEC - BASE_AMBIENT_GAP_MIN_SEC);
        _clearAmbientGapTimer();
        _ambientGapTimer = setTimeout(() => {
          _ambientGapTimer = null;
          if (gen !== _musicGen) return;
          _playNextTrack();
        }, gapSec * 1000);
      } else {
        _playNextTrack();
      }
    }
  };

  musicSource = source;
  musicGainNode = gainNode;
  const delaySec = url.includes('level-2-start.mp3') ? 2 : 0;
  const defaultOffset = url.includes('level4.mp3') ? 3 : 0;
  const resumeOffset = (!isCombatMusicPlaying && _trackResumeOffsets.has(url))
    ? _trackResumeOffsets.get(url)
    : defaultOffset;
  const safeOffset = Math.min(resumeOffset, Math.max(0, buffer.duration - 0.5));

  // Gently fade out the base ambient track before entering the quiet gap
  if (isBaseAmbient && !loop) {
    const remainingSec = buffer.duration - safeOffset;
    const fadeOutSec = 3.0;
    if (remainingSec > fadeInSec + fadeOutSec + 1.0) {
      const endAt = now + delaySec + remainingSec;
      gainNode.gain.setValueAtTime(_musicBaseGain, endAt - fadeOutSec);
      gainNode.gain.linearRampToValueAtTime(0.0001, endAt);
    }
  }

  _currentTrackUrl = url;
  _currentTrackStartedAt = now + delaySec;
  _currentTrackOffset = safeOffset;
  _currentTrackDuration = buffer.duration;
  _currentTrackIsCombat = isCombatMusicPlaying;

  source.start(now + delaySec, safeOffset);
}

/**
 * Smoothly ducks or restores background music (e.g. during video cutscenes).
 */
export function setMusicDucking(ducked, fadeSec = 0.5, factor = 0.12) {
  _musicDuckFactor = ducked ? factor : 1;
  _rampMusicBus(fadeSec);
}

// ── Title screen theme tune & subterranean gate ambience ────────────────────
let _themeTuneSource = null;
let _themeTuneGain = null;
let _themeTunePending = false;
let _introAmbSource = null;
let _introAmbGain = null;
let _introAmbPending = false;
let _introMuted = false;

export function isIntroAudioMuted() {
  return _introMuted;
}

export function setIntroAudioMuted(muted) {
  _introMuted = !!muted;
  try {
    const ctx = getCtx();
    const now = ctx.currentTime;
    if (_themeTuneGain) {
      _themeTuneGain.gain.cancelScheduledValues(now);
      _themeTuneGain.gain.setValueAtTime(_themeTuneGain.gain.value, now);
      _themeTuneGain.gain.linearRampToValueAtTime(_introMuted ? 0 : 0.32, now + 0.35);
    }
    if (_introAmbGain) {
      _introAmbGain.gain.cancelScheduledValues(now);
      _introAmbGain.gain.setValueAtTime(_introAmbGain.gain.value, now);
      _introAmbGain.gain.linearRampToValueAtTime(_introMuted ? 0 : 0.24, now + 0.35);
    }
  } catch (_) {}
}

export async function playThemeTune() {
  if (_themeTuneSource || _themeTunePending) return;
  _themeTunePending = true;
  // Unlock the AudioContext synchronously while still inside the user-gesture
  // call stack. Chrome requires resume() to be called before the first await,
  // otherwise the gesture is consumed and resume() silently does nothing.
  getCtx();
  const url = asset('/sounds/backing/theme-tune.mp3');
  const buffer = await getBuffer(url);
  _themeTunePending = false;
  if (!buffer) return;
  try {
    const ctx = getCtx();
    // Stop any already-playing theme
    if (_themeTuneSource) {
      try { _themeTuneSource.stop(); } catch (_) {}
      _themeTuneSource = null;
      _themeTuneGain = null;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(_introMuted ? 0 : 0.32, ctx.currentTime + 2.2);
    source.connect(gainNode);
    gainNode.connect(_getMusicBus());
    source.start(0);
    _themeTuneSource = source;
    _themeTuneGain = gainNode;
  } catch (err) {
    console.warn('[audio] playThemeTune failed:', err);
  }
}

export async function startIntroAmbience() {
  if (_introAmbSource || _introAmbPending) return;
  _introAmbPending = true;
  getCtx();
  const url = asset('/sounds/intro/gate-ambience.mp3');
  const buffer = await getBuffer(url);
  _introAmbPending = false;
  if (!buffer) return;
  try {
    const ctx = getCtx();
    if (_introAmbSource) {
      try { _introAmbSource.stop(); } catch (_) {}
      _introAmbSource = null;
      _introAmbGain = null;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(_introMuted ? 0 : 0.24, ctx.currentTime + 1.8);
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
    _introAmbSource = source;
    _introAmbGain = gainNode;
  } catch (err) {
    console.warn('[audio] startIntroAmbience failed:', err);
  }
}

export function fadeOutThemeTune(durationMs) {
  const durationS = Math.max(0.05, durationMs / 1000);
  if (_themeTuneGain && _themeTuneSource) {
    try {
      const ctx = getCtx();
      _themeTuneGain.gain.cancelScheduledValues(ctx.currentTime);
      _themeTuneGain.gain.setValueAtTime(_themeTuneGain.gain.value, ctx.currentTime);
      _themeTuneGain.gain.linearRampToValueAtTime(0, ctx.currentTime + durationS);
    } catch (_) {}
    const src = _themeTuneSource;
    _themeTuneSource = null;
    _themeTuneGain = null;
    setTimeout(() => { try { src.stop(); } catch (_) {} }, durationMs + 100);
  }
  if (_introAmbGain && _introAmbSource) {
    try {
      const ctx = getCtx();
      _introAmbGain.gain.cancelScheduledValues(ctx.currentTime);
      _introAmbGain.gain.setValueAtTime(_introAmbGain.gain.value, ctx.currentTime);
      _introAmbGain.gain.linearRampToValueAtTime(0, ctx.currentTime + durationS);
    } catch (_) {}
    const src = _introAmbSource;
    _introAmbSource = null;
    _introAmbGain = null;
    setTimeout(() => { try { src.stop(); } catch (_) {} }, durationMs + 100);
  }
}

export async function playInventorySortSound() {
  const buffer = await getBuffer(asset('/sounds/actions/inventory-sort.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playInventorySortSound failed:', err);
  }
}

/**
 * Plays the wall button press sound.
 */
export function playButtonClickSound() {
  playSoundByUrl(asset('/sounds/actions/button-press.mp3'), 0.8);
}

export async function playTrapSound() {
  const buffer = await getBuffer(asset('/sounds/items/trap.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.9;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playTrapSound failed:', err);
  }
}

export async function playLearntSound() {
  const buffer = await getBuffer(asset('/sounds/learnt.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playLearntSound failed:', err);
  }
}

export async function playRelicSound() {
  const buffer = await getBuffer(asset('/sounds/items/relic.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.85;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playRelicSound failed:', err);
  }
}

export async function playSuccessSound() {
  const buffer = await getBuffer(asset('/sounds/items/success.mp3'));
  if (!buffer) return;
  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gainNode = ctx.createGain();
    gainNode.gain.value = 0.8;
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
  } catch (err) {
    console.warn('[audio] playSuccessSound failed:', err);
  }
}

let _elementFloorSource = null;
let _elementFloorGain = null;
let _elementFloorUrl = null;

export async function setElementFloorSound(url) {
  if (_elementFloorUrl === url) return;
  _elementFloorUrl = url;

  if (_elementFloorGain && _elementFloorSource) {
    const ctx = getCtx();
    const now = ctx.currentTime;
    _elementFloorGain.gain.cancelScheduledValues(now);
    _elementFloorGain.gain.setValueAtTime(_elementFloorGain.gain.value, now);
    _elementFloorGain.gain.linearRampToValueAtTime(0, now + 0.3);
    const src = _elementFloorSource;
    setTimeout(() => { try { src.stop(); } catch (_) {} }, 300);
    _elementFloorSource = null;
    _elementFloorGain = null;
  }

  if (!url) return;

  const buffer = await getBuffer(asset(url));
  if (!buffer || _elementFloorUrl !== url) return;

  try {
    const ctx = getCtx();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 0.3);
    source.connect(gainNode);
    gainNode.connect(_getSfxBus());
    source.start(0);
    _elementFloorSource = source;
    _elementFloorGain = gainNode;
  } catch (err) {
    console.warn('[audio] setElementFloorSound failed:', err);
  }
}

/**
 * Procedural cave water-droplet "plip" sound with a subtle damp-stone echo.
 * Used for rare dripping ceiling tiles when the party is nearby.
 * Only plays if the AudioContext is already unlocked/running.
 */
export function playWaterDripSound(volume = 0.25) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.45, Math.max(0.01, volume));

    // Randomize pitch slightly per droplet so repeated drips sound organic
    const startFreq = 720 + Math.random() * 320;
    const endFreq = startFreq * (2.05 + Math.random() * 0.35);

    const triggerPlip = (time, gainPeak, f0, f1, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, time);
      osc.frequency.exponentialRampToValueAtTime(f1, time + dur * 0.68);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(gainPeak, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      osc.connect(gain);
      gain.connect(bus);
      osc.start(time);
      osc.stop(time + dur + 0.01);
    };

    // Main water droplet plip
    triggerPlip(now, vol, startFreq, endFreq, 0.085);
    // Soft subterranean cave echo
    triggerPlip(now + 0.115, vol * 0.26, startFreq * 0.94, endFreq * 0.90, 0.105);
  } catch (_) {}
}

let _ambientNoiseBuf = null;
function _getAmbientNoiseBuffer(ctx) {
  if (_ambientNoiseBuf && _ambientNoiseBuf.sampleRate === ctx.sampleRate) return _ambientNoiseBuf;
  const len = Math.floor(ctx.sampleRate * 1.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  _ambientNoiseBuf = buf;
  return buf;
}

/** Faint distant iron chain clink for gently swaying ceiling chains. */
export function playChainClinkSound(volume = 0.12) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.22, Math.max(0.008, volume));
    const base = 1650 + Math.random() * 420;
    const partials = [
      { f: base, g: vol, d: 0.11, t: 0 },
      { f: base * 1.48, g: vol * 0.6, d: 0.09, t: 0.035 },
      { f: base * 2.13, g: vol * 0.3, d: 0.06, t: 0.07 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.f, now + p.t);
      gain.gain.setValueAtTime(0.0001, now + p.t);
      gain.gain.linearRampToValueAtTime(p.g, now + p.t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.t + p.d);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(now + p.t);
      osc.stop(now + p.t + p.d + 0.01);
    }
  } catch (_) {}
}

/** Soft damp draft/hiss from wall vents and floor grates. */
export function playVentDraftSound(volume = 0.10) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.18, Math.max(0.008, volume));

    const src = ctx.createBufferSource();
    src.buffer = _getAmbientNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(380 + Math.random() * 240, now);
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    const dur = 0.55 + Math.random() * 0.35;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + dur * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now, Math.random() * 0.4, dur + 0.02);
  } catch (_) {}
}

/** Tiny dry mortar/pebble trickle clatter for cracked walls. */
export function playPebbleCrumbleSound(volume = 0.14) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.24, Math.max(0.008, volume));
    const count = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i++) {
      const t = now + i * (0.045 + Math.random() * 0.045);
      const src = ctx.createBufferSource();
      src.buffer = _getAmbientNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400 + Math.random() * 1600, t);
      filter.Q.value = 3.2;

      const gain = ctx.createGain();
      const g = vol * (0.65 + Math.random() * 0.5);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(g, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      src.start(t, Math.random() * 0.8, 0.04);
    }
  } catch (_) {}
}

/** Subtle crystalline frost shimmer / ice creak in ice zones. */
export function playIceCreakSound(volume = 0.10) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.18, Math.max(0.006, volume));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const f0 = 2100 + Math.random() * 700;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * (1.15 + Math.random() * 0.15), now + 0.18);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch (_) {}
}

/** Soft distant fire/lava ember crackle in flame zones. */
export function playEmberCrackleSound(volume = 0.12) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.22, Math.max(0.008, volume));
    const snaps = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < snaps; i++) {
      const t = now + i * (0.04 + Math.random() * 0.08);
      const src = ctx.createBufferSource();
      src.buffer = _getAmbientNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2200 + Math.random() * 1400, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol * (0.7 + Math.random() * 0.4), t + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus);
      src.start(t, Math.random() * 0.8, 0.03);
    }
  } catch (_) {}
}

/** Soft low bog gas bubble pop in swamp zones. */
export function playSwampBubbleSound(volume = 0.16) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.28, Math.max(0.008, volume));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const f0 = 190 + Math.random() * 75;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 2.4, now + 0.065);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.10);
  } catch (_) {}
}

/** Low hollow abyssal wind sigh near the chasm bridge. */
export function playChasmWindSound(volume = 0.12) {
  if (!audioCtx || audioCtx.state !== 'running' || volume <= 0.005) return;
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    const bus = _getSfxBus();
    const vol = Math.min(0.20, Math.max(0.008, volume));

    const src = ctx.createBufferSource();
    src.buffer = _getAmbientNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(170 + Math.random() * 80, now);
    filter.frequency.linearRampToValueAtTime(240 + Math.random() * 90, now + 0.7);
    filter.frequency.linearRampToValueAtTime(150, now + 1.4);
    filter.Q.value = 3.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.42);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now, 0, 1.45);
  } catch (_) {}
}
