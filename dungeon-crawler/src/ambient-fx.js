import * as THREE from 'three';
import {
  playWaterDripSound,
  playChainClinkSound,
  playVentDraftSound,
  playPebbleCrumbleSound,
  playIceCreakSound,
  playEmberCrackleSound,
  playSwampBubbleSound,
  playChasmWindSound,
} from './audio.js';

// ─────────────────────────────────────────────────────────────────────────────
//  AMBIENT DUNGEON FX — Subtle, thinly-spread background animations & proximity SFX
//  1. Common corridors/rooms: shaft dust beams, swaying chains, grate/vent mist,
//     wall drain trickles, crumbling cracked-wall pebbles.
//  2. Zone-specific atmosphere: ice frost motes/mist, flame embers, swamp bubbles,
//     fungal spores, chasm bridge abyssal wisps, demon embers & cauldron smoke.
// ─────────────────────────────────────────────────────────────────────────────

const CELL = 2;
const WALL_H = 2;

const _groups = [];
const _disposableMats = [];
const _emitters = [];      // level-owned emitters cleared in clearAmbientFx()
const _objectEmitters = []; // object-attached emitters (chains, cauldrons)

// Shared lazy GPU assets
let _softPuffTex = null;
let _softMoteTex = null;
let _pebbleGeo = null;
let _pebbleMat = null;
let _waterDropGeo = null;
let _waterDropMat = null;
let _puddleGeo = null;
let _bubbleGeo = null;

function _makeRadialCanvasTex(stops) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function _ensureAssets() {
  if (!_softPuffTex) {
    _softPuffTex = _makeRadialCanvasTex([
      [0.0, 'rgba(255,255,255,0.65)'],
      [0.45, 'rgba(255,255,255,0.22)'],
      [1.0, 'rgba(255,255,255,0.0)'],
    ]);
  }
  if (!_softMoteTex) {
    _softMoteTex = _makeRadialCanvasTex([
      [0.0, 'rgba(255,255,255,1.0)'],
      [0.35, 'rgba(255,255,255,0.65)'],
      [1.0, 'rgba(255,255,255,0.0)'],
    ]);
  }
  if (!_pebbleGeo) {
    _pebbleGeo = new THREE.DodecahedronGeometry(0.017, 0);
    _pebbleMat = new THREE.MeshStandardMaterial({
      color: 0x3a3b38,
      roughness: 0.95,
      metalness: 0.02,
    });
  }
  if (!_waterDropGeo) {
    _waterDropGeo = new THREE.SphereGeometry(0.016, 6, 5);
    _waterDropMat = new THREE.MeshStandardMaterial({
      color: 0x1a2c3b,
      emissive: 0x0a1520,
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.18,
      transparent: true,
      opacity: 0.78,
    });
  }
  if (!_puddleGeo) {
    _puddleGeo = new THREE.CircleGeometry(0.18, 12);
    _puddleGeo.rotateX(-Math.PI / 2);
  }
  if (!_bubbleGeo) {
    _bubbleGeo = new THREE.SphereGeometry(0.044, 8, 6);
  }
}

function _mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministically thin a list of [r, c] cells (or {r, c} objects) with spacing & cap. */
function _thinSample(items, { ratio = 0.35, minSpacing = 6, maxCount = 5, seed = 0x12345 } = {}) {
  if (!items || items.length === 0) return [];
  const rng = _mulberry32(seed);
  // Deterministic Fisher-Yates copy
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  const picked = [];
  const target = Math.max(1, Math.min(maxCount, Math.round(copy.length * ratio)));
  for (const item of copy) {
    if (picked.length >= target) break;
    const r = Array.isArray(item) ? item[0] : item.r;
    const c = Array.isArray(item) ? item[1] : item.c;
    const tooClose = picked.some((p) => {
      const pr = Array.isArray(p) ? p[0] : p.r;
      const pc = Array.isArray(p) ? p[1] : p.c;
      return Math.max(Math.abs(pr - r), Math.abs(pc - c)) < minSpacing;
    });
    if (tooClose) continue;
    picked.push(item);
  }
  return picked;
}

function _makeSprite(tex, color, opacity, additive = false) {
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  _disposableMats.push(mat);
  const sp = new THREE.Sprite(mat);
  sp.userData.noAO = true;
  return sp;
}

function _trackGroup(scene, group) {
  scene.add(group);
  _groups.push({ scene, group });
}

export function clearAmbientFx(scene) {
  for (const entry of _groups) {
    if (entry.group.parent) entry.group.parent.remove(entry.group);
    else (scene || entry.scene)?.remove(entry.group);
  }
  _groups.length = 0;
  for (const mat of _disposableMats) {
    try { mat.dispose(); } catch (_) {}
  }
  _disposableMats.length = 0;
  _emitters.length = 0;
}

export function clearObjectAmbientFx() {
  _objectEmitters.length = 0;
}

// ─────────────────────────────────────────────────────────────────────────────
//  1. COMMON DUNGEON CORRIDORS & ROOMS
// ─────────────────────────────────────────────────────────────────────────────

/** 1.1 Sparkly magical particles of light drifting down from rare ceiling shafts/root-holes. */
export function addShaftLightBeams(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.4, minSpacing: 8, maxCount: 4, seed: 0x54af7 });
  if (chosen.length === 0) return;
  _ensureAssets();

  const sparkleColors = [0xfff2c2, 0xd8f5ff, 0xffe49e, 0xffffff];

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x111);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, WALL_H - 0.01, wz);

    // 11 twinkling magical light motes drifting down from the ceiling opening
    const motes = [];
    for (let i = 0; i < 11; i++) {
      const col = sparkleColors[i % sparkleColors.length];
      const sp = _makeSprite(_softMoteTex, col, 0, true);
      const baseScale = 0.022 + rng() * 0.032;
      sp.scale.setScalar(baseScale);
      const angle = rng() * Math.PI * 2;
      const rad = 0.06 + rng() * 0.36;
      const y = -rng() * (WALL_H * 0.88);
      sp.position.set(Math.cos(angle) * rad, y, Math.sin(angle) * rad);
      group.add(sp);
      motes.push({
        sp,
        baseScale,
        baseX: sp.position.x,
        baseZ: sp.position.z,
        phase: rng() * Math.PI * 2,
        twinkleFreq: 2.4 + rng() * 3.8,
        speed: 0.08 + rng() * 0.08,
        maxOp: 0.55 + rng() * 0.38,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'shaftDust', wx, wz, motes, t: rng() * 10 });
  }
}

/** 1.2 Gently swaying ceiling chains (registered sparsely on ~45% of placed chains). */
export function registerSwayingChain(holder, row, col, { force = false } = {}) {
  if (!holder) return;
  const rng = _mulberry32((row * 83492791) ^ (col * 297121507) ^ 0xca14);
  if (!force && rng() > 0.45) return; // keep it rare so only some chains subtly sway
  _objectEmitters.push({
    type: 'swayChain',
    holder,
    wx: col * CELL,
    wz: row * CELL,
    t: rng() * Math.PI * 2,
    freq: 0.75 + rng() * 0.45,
    amp: 0.024 + rng() * 0.018,
    clinkTimer: 3 + rng() * 7,
  });
}

/** 1.3a Rising subtle vapor mist from rare floor grates / floor drains. */
export function addGrateMist(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.35, minSpacing: 8, maxCount: 4, seed: 0x67a7e });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x222);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, 0.04, wz);

    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const sp = _makeSprite(_softPuffTex, 0x9aa89e, 0, false);
      group.add(sp);
      const life = 3.2 + rng() * 2.0;
      puffs.push({
        sp,
        age: rng() * life,
        life,
        ox: (rng() - 0.5) * 0.28,
        oz: (rng() - 0.5) * 0.28,
        driftX: (rng() - 0.5) * 0.08,
        driftZ: (rng() - 0.5) * 0.08,
        rise: 0.16 + rng() * 0.08,
        maxOp: 0.13 + rng() * 0.06,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'risingMist', wx, wz, puffs, sfxTimer: 4 + rng() * 6, hasDraftSfx: true });
  }
}

/** 1.3b Wispy damp mist drifting out of rare wall vents. */
export function addWallVentMist(scene, faces) {
  const chosen = _thinSample(faces, { ratio: 0.35, minSpacing: 8, maxCount: 4, seed: 0x7e47 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const { r, c, d } of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x333);
    const group = new THREE.Group();
    // Inward normal pointing away from the wall face into the corridor
    const nx = -d.dc;
    const nz = -d.dr;
    const wx = c * CELL + d.ox + nx * 0.06;
    const wz = r * CELL + d.oz + nz * 0.06;
    group.position.set(wx, WALL_H * 0.62, wz);

    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const sp = _makeSprite(_softPuffTex, 0x9aa6a0, 0, false);
      group.add(sp);
      const life = 2.8 + rng() * 1.6;
      puffs.push({
        sp,
        age: rng() * life,
        life,
        ox: (rng() - 0.5) * 0.20,
        oz: (rng() - 0.5) * 0.20,
        driftX: nx * (0.20 + rng() * 0.10),
        driftZ: nz * (0.20 + rng() * 0.10),
        rise: 0.04 + rng() * 0.05,
        maxOp: 0.13 + rng() * 0.05,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'risingMist', wx, wz, puffs, sfxTimer: 3.5 + rng() * 6, hasDraftSfx: true });
  }
}

/** 1.4 Dark water trickling out of rare wall drains into a subtle floor puddle shimmer. */
export function addWallDrainTrickles(scene, faces) {
  const chosen = _thinSample(faces, { ratio: 0.4, minSpacing: 8, maxCount: 4, seed: 0xda14 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const { r, c, d } of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x444);
    const group = new THREE.Group();
    const nx = -d.dc;
    const nz = -d.dr;
    const wx = c * CELL + d.ox + nx * 0.04;
    const wz = r * CELL + d.oz + nz * 0.04;
    group.position.set(wx, 0, wz);

    // Subtle dark wet floor puddle right beneath the drain
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x101c26,
      roughness: 0.08,
      metalness: 0.22,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    _disposableMats.push(puddleMat);
    const puddle = new THREE.Mesh(_puddleGeo, puddleMat);
    puddle.position.set(nx * 0.14, 0.012, nz * 0.14);
    puddle.userData.noAO = true;
    group.add(puddle);

    // 3 cascading dark water droplets trickling down from the drain opening (y ~0.52)
    const drops = [];
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(_waterDropGeo, _waterDropMat);
      mesh.userData.noAO = true;
      group.add(mesh);
      drops.push({
        mesh,
        t: rng(),
        speed: 0.75 + rng() * 0.45,
        sideOff: (rng() - 0.5) * 0.12,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({
      type: 'wallDrain',
      wx,
      wz,
      nx,
      nz,
      puddle,
      drops,
      sfxTimer: 2 + rng() * 4,
    });
  }
}

/** 1.5 Intermittent crumbling mortar / falling pebbles on rare cracked wall faces. */
export function addCrackedWallPebbles(scene, faces) {
  const chosen = _thinSample(faces, { ratio: 0.3, minSpacing: 9, maxCount: 4, seed: 0xc8ac });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const { r, c, d } of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x555);
    const group = new THREE.Group();
    const nx = -d.dc;
    const nz = -d.dr;
    const wx = c * CELL + d.ox + nx * 0.04;
    const wz = r * CELL + d.oz + nz * 0.04;
    group.position.set(wx, 0, wz);

    const pebbles = [];
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(_pebbleGeo, _pebbleMat);
      mesh.visible = false;
      mesh.userData.noAO = true;
      group.add(mesh);
      pebbles.push({
        mesh,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rotSpeed: (rng() - 0.5) * 8,
        active: false,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({
      type: 'crackedPebbles',
      wx,
      wz,
      nx,
      nz,
      pebbles,
      cooldown: 3 + rng() * 7,
      bursting: false,
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  2. ZONE-SPECIFIC ATMOSPHERE (all thinly spread!)
// ─────────────────────────────────────────────────────────────────────────────

/** 2.1 Ice zones: sparse sparkling frost motes + low cold floor mist + rare crystalline creak. */
export function addIceZoneAtmosphere(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.16, minSpacing: 5, maxCount: 5, seed: 0x1ce0 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x666);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, 0, wz);

    const motes = [];
    for (let i = 0; i < 5; i++) {
      const sp = _makeSprite(_softMoteTex, 0xb8ecff, 0, true);
      sp.scale.setScalar(0.026 + rng() * 0.024);
      const bx = (rng() - 0.5) * 1.4;
      const bz = (rng() - 0.5) * 1.4;
      sp.position.set(bx, rng() * WALL_H, bz);
      group.add(sp);
      motes.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        fallSpeed: 0.12 + rng() * 0.10,
        maxOp: 0.45 + rng() * 0.30,
      });
    }

    // One low cold floor mist wisp
    const mist = _makeSprite(_softPuffTex, 0xa8dcf0, 0.11, false);
    mist.scale.set(1.4, 0.42, 1);
    mist.position.set(0, 0.18, 0);
    group.add(mist);

    _trackGroup(scene, group);
    _emitters.push({ type: 'iceZone', wx, wz, motes, mist, t: rng() * 10, sfxTimer: 5 + rng() * 8 });
  }
}

/** 2.2 Flame & lava zones: sparse lazy rising glowing embers + rare crackle. */
export function addFlameZoneAtmosphere(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.18, minSpacing: 5, maxCount: 5, seed: 0xf1a3 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x777);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, 0, wz);

    const embers = [];
    for (let i = 0; i < 6; i++) {
      const col = i % 2 === 0 ? 0xff8c2b : 0xffcc44;
      const sp = _makeSprite(_softMoteTex, col, 0, true);
      sp.scale.setScalar(0.028 + rng() * 0.026);
      const bx = (rng() - 0.5) * 1.3;
      const bz = (rng() - 0.5) * 1.3;
      sp.position.set(bx, rng() * WALL_H, bz);
      group.add(sp);
      embers.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        riseSpeed: 0.24 + rng() * 0.20,
        maxOp: 0.60 + rng() * 0.30,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'flameZone', wx, wz, embers, t: rng() * 10, sfxTimer: 4 + rng() * 7 });
  }
}

/** 2.3a Swamp zones: sparse murky floor gas bubbles swelling & popping. */
export function addSwampZoneAtmosphere(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.15, minSpacing: 5, maxCount: 5, seed: 0x5aa3 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x888);
    const group = new THREE.Group();
    const wx = c * CELL + (rng() - 0.5) * 0.8;
    const wz = r * CELL + (rng() - 0.5) * 0.8;
    group.position.set(wx, 0.014, wz);

    const bubMat = new THREE.MeshStandardMaterial({
      color: 0x456b30,
      emissive: 0x162b10,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      transparent: true,
      opacity: 0.72,
    });
    _disposableMats.push(bubMat);
    const bubble = new THREE.Mesh(_bubbleGeo, bubMat);
    bubble.userData.noAO = true;
    group.add(bubble);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6c9e48,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    _disposableMats.push(ringMat);
    const ring = new THREE.Mesh(_puddleGeo, ringMat);
    ring.userData.noAO = true;
    group.add(ring);

    _trackGroup(scene, group);
    _emitters.push({
      type: 'swampBubble',
      wx,
      wz,
      bubble,
      ring,
      ringMat,
      phase: 'wait',
      timer: rng() * 5.0,
      waitDur: 2.8 + rng() * 4.2,
    });
  }
}

/** 2.3b Fungal zones: sparse slow-bobbing bioluminescent spores. */
export function addFungalZoneAtmosphere(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.16, minSpacing: 5, maxCount: 5, seed: 0xf046 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0x999);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, 0, wz);

    const spores = [];
    for (let i = 0; i < 5; i++) {
      const col = i % 2 === 0 ? 0x66f0a8 : 0xa4ff5c;
      const sp = _makeSprite(_softMoteTex, col, 0, true);
      sp.scale.setScalar(0.026 + rng() * 0.022);
      const bx = (rng() - 0.5) * 1.4;
      const by = 0.35 + rng() * 1.25;
      const bz = (rng() - 0.5) * 1.4;
      sp.position.set(bx, by, bz);
      group.add(sp);
      spores.push({
        sp,
        bx,
        by,
        bz,
        phase: rng() * Math.PI * 2,
        speed: 0.45 + rng() * 0.4,
        maxOp: 0.42 + rng() * 0.32,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'fungalSpores', wx, wz, spores, t: rng() * 10 });
  }
}

/** 2.4 Chasm bridge: sparse rising abyssal wisps flanking the open-air bridge + hollow wind sigh. */
export function addChasmBridgeAtmosphere(scene, bridgeCells) {
  const chosen = _thinSample(bridgeCells, { ratio: 0.5, minSpacing: 2, maxCount: 3, seed: 0xc4a5 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0xaaa);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, -0.6, wz);

    const puffs = [];
    for (let i = 0; i < 4; i++) {
      const sp = _makeSprite(_softPuffTex, 0x3b3552, 0, false);
      group.add(sp);
      const life = 4.2 + rng() * 2.2;
      const side = i % 2 === 0 ? -1 : 1;
      puffs.push({
        sp,
        age: rng() * life,
        life,
        ox: (rng() - 0.5) * 0.8,
        oz: side * (1.2 + rng() * 0.9),
        driftX: (rng() - 0.5) * 0.12,
        driftZ: -side * 0.06,
        rise: 0.36 + rng() * 0.16,
        maxOp: 0.18 + rng() * 0.08,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'chasmWisps', wx, wz, puffs, sfxTimer: 3 + rng() * 5 });
  }
}

/** 2.5a Demon wall zones: sparse floating dark-crimson ember motes. */
export function addDemonZoneAtmosphere(scene, cells) {
  const chosen = _thinSample(cells, { ratio: 0.14, minSpacing: 6, maxCount: 4, seed: 0xde30 });
  if (chosen.length === 0) return;
  _ensureAssets();

  for (const [r, c] of chosen) {
    const rng = _mulberry32((r * 73856093) ^ (c * 19349663) ^ 0xbbb);
    const group = new THREE.Group();
    const wx = c * CELL;
    const wz = r * CELL;
    group.position.set(wx, 0, wz);

    const embers = [];
    for (let i = 0; i < 4; i++) {
      const col = i % 2 === 0 ? 0xcc2222 : 0xff5522;
      const sp = _makeSprite(_softMoteTex, col, 0, true);
      sp.scale.setScalar(0.024 + rng() * 0.022);
      const bx = (rng() - 0.5) * 1.3;
      const bz = (rng() - 0.5) * 1.3;
      sp.position.set(bx, rng() * WALL_H, bz);
      group.add(sp);
      embers.push({
        sp,
        bx,
        bz,
        phase: rng() * Math.PI * 2,
        riseSpeed: 0.16 + rng() * 0.14,
        maxOp: 0.45 + rng() * 0.25,
      });
    }

    _trackGroup(scene, group);
    _emitters.push({ type: 'flameZone', wx, wz, embers, t: rng() * 10, sfxTimer: 999 });
  }
}

/** 2.5b Interactive cauldron curling smoke + tiny sparks. */
export function registerCauldronSmoke(parentGroup, wx, wz, cauldronLevel = 2) {
  if (!parentGroup) return;
  _ensureAssets();

  const smokeColor = cauldronLevel === 4 ? 0x6e2020 : cauldronLevel === 3 ? 0x3b6e5c : 0x4c7838;
  const sparkColor = cauldronLevel === 4 ? 0xff4422 : cauldronLevel === 3 ? 0x55ffd8 : 0x99ff55;

  const holder = new THREE.Group();
  holder.position.set(wx, 0.58, wz);
  parentGroup.add(holder);

  const puffs = [];
  for (let i = 0; i < 4; i++) {
    const sp = _makeSprite(_softPuffTex, smokeColor, 0, false);
    holder.add(sp);
    const life = 2.6 + i * 0.45;
    puffs.push({
      sp,
      age: (i / 4) * life,
      life,
      ox: (Math.random() - 0.5) * 0.14,
      oz: (Math.random() - 0.5) * 0.14,
      driftX: (Math.random() - 0.5) * 0.06,
      driftZ: (Math.random() - 0.5) * 0.06,
      rise: 0.28 + Math.random() * 0.10,
      maxOp: 0.24,
    });
  }

  const sparks = [];
  for (let i = 0; i < 3; i++) {
    const sp = _makeSprite(_softMoteTex, sparkColor, 0, true);
    sp.scale.setScalar(0.025);
    holder.add(sp);
    sparks.push({
      sp,
      phase: i * 2.1,
      y: Math.random() * 0.85,
      riseSpeed: 0.30 + Math.random() * 0.18,
    });
  }

  _objectEmitters.push({
    type: 'cauldron',
    holder,
    wx,
    wz,
    puffs,
    sparks,
    t: Math.random() * 10,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
//  UPDATE LOOP
// ─────────────────────────────────────────────────────────────────────────────

const CULL_DIST_SQ = (CELL * 9) ** 2;

function _proximityVol(camera, wx, wz, maxDist, maxVol) {
  if (!camera?.position) return 0;
  const dist = Math.hypot(camera.position.x - wx, camera.position.z - wz);
  if (dist >= maxDist) return 0;
  return maxVol * Math.pow(1 - dist / maxDist, 1.5);
}

function _tickEmitter(e, step, camera) {
  if (camera?.position) {
    const dx = camera.position.x - e.wx;
    const dz = camera.position.z - e.wz;
    if (dx * dx + dz * dz > CULL_DIST_SQ) return;
  }

  switch (e.type) {
    case 'shaftDust': {
      e.t += step;
      for (const m of e.motes) {
        m.sp.position.y -= m.speed * step;
        if (m.sp.position.y < -WALL_H * 0.90) m.sp.position.y = -0.04;
        const norm = -m.sp.position.y / (WALL_H * 0.90);
        const env = Math.sin(norm * Math.PI);
        // Gentle sparkle pulse (twinkles brightly then dims smoothly)
        const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(e.t * m.twinkleFreq + m.phase), 2);
        m.sp.position.x = m.baseX + Math.sin(e.t * 0.9 + m.phase) * 0.09;
        m.sp.position.z = m.baseZ + Math.cos(e.t * 0.8 + m.phase) * 0.09;
        m.sp.scale.setScalar(m.baseScale * (0.75 + 0.55 * twinkle));
        m.sp.material.opacity = m.maxOp * env * twinkle;
      }
      break;
    }

    case 'swayChain': {
      if (!e.holder.parent) return;
      e.t += step * e.freq;
      e.holder.rotation.z = Math.sin(e.t) * e.amp;
      e.holder.rotation.x = Math.cos(e.t * 0.67) * (e.amp * 0.6);
      e.clinkTimer -= step;
      if (e.clinkTimer <= 0) {
        e.clinkTimer = 5.5 + Math.random() * 8.0;
        const vol = _proximityVol(camera, e.wx, e.wz, CELL * 3.0, 0.14);
        if (vol > 0.01) playChainClinkSound(vol);
      }
      break;
    }

    case 'risingMist':
    case 'chasmWisps': {
      const isChasm = e.type === 'chasmWisps';
      for (const p of e.puffs) {
        p.age += step;
        if (p.age >= p.life) p.age -= p.life;
        const u = p.age / p.life;
        const env = Math.sin(u * Math.PI);
        p.sp.position.set(
          p.ox + p.driftX * p.age,
          p.rise * p.age,
          p.oz + p.driftZ * p.age
        );
        const sc = (isChasm ? 0.85 : 0.28) + u * (isChasm ? 1.15 : 0.48);
        p.sp.scale.setScalar(sc);
        p.sp.material.opacity = p.maxOp * env;
      }
      if (isChasm || e.hasDraftSfx) {
        e.sfxTimer -= step;
        if (e.sfxTimer <= 0) {
          e.sfxTimer = isChasm ? (6 + Math.random() * 7) : (5 + Math.random() * 8);
          const vol = _proximityVol(camera, e.wx, e.wz, CELL * (isChasm ? 4.0 : 2.8), isChasm ? 0.14 : 0.10);
          if (vol > 0.01) {
            if (isChasm) playChasmWindSound(vol);
            else playVentDraftSound(vol);
          }
        }
      }
      break;
    }

    case 'wallDrain': {
      for (const d of e.drops) {
        d.t += d.speed * step;
        if (d.t >= 1) d.t -= 1;
        const y = 0.54 * (1 - d.t * d.t);
        const outDist = 0.04 + d.t * 0.12;
        d.mesh.position.set(
          e.nx * outDist + (e.nz !== 0 ? d.sideOff : 0),
          Math.max(0.02, y),
          e.nz * outDist + (e.nx !== 0 ? d.sideOff : 0)
        );
        d.mesh.scale.set(0.7, 1.35, 0.7);
      }
      e.sfxTimer -= step;
      if (e.sfxTimer <= 0) {
        e.sfxTimer = 2.4 + Math.random() * 3.5;
        const vol = _proximityVol(camera, e.wx, e.wz, CELL * 3.0, 0.16);
        if (vol > 0.01) playWaterDripSound(vol);
      }
      break;
    }

    case 'crackedPebbles': {
      if (!e.bursting) {
        e.cooldown -= step;
        if (e.cooldown <= 0) {
          e.bursting = true;
          for (const p of e.pebbles) {
            p.active = true;
            p.mesh.visible = true;
            const along = (Math.random() - 0.5) * 0.45;
            p.x = e.nx * 0.05 + (e.nz !== 0 ? along : 0);
            p.y = 0.9 + Math.random() * 0.85;
            p.z = e.nz * 0.05 + (e.nx !== 0 ? along : 0);
            p.vx = e.nx * (0.18 + Math.random() * 0.25);
            p.vy = -0.1 - Math.random() * 0.2;
            p.vz = e.nz * (0.18 + Math.random() * 0.25);
            p.mesh.position.set(p.x, p.y, p.z);
          }
          const vol = _proximityVol(camera, e.wx, e.wz, CELL * 3.2, 0.16);
          if (vol > 0.01) playPebbleCrumbleSound(vol);
        }
      } else {
        let anyActive = false;
        for (const p of e.pebbles) {
          if (!p.active) continue;
          p.vy -= 5.2 * step;
          p.x += p.vx * step;
          p.y += p.vy * step;
          p.z += p.vz * step;
          p.mesh.rotation.x += p.rotSpeed * step;
          p.mesh.rotation.y += p.rotSpeed * 0.7 * step;
          if (p.y <= 0.02) {
            p.active = false;
            p.mesh.visible = false;
          } else {
            p.mesh.position.set(p.x, p.y, p.z);
            anyActive = true;
          }
        }
        if (!anyActive) {
          e.bursting = false;
          e.cooldown = 5.5 + Math.random() * 8.5;
        }
      }
      break;
    }

    case 'iceZone': {
      e.t += step;
      e.mist.material.opacity = 0.08 + Math.sin(e.t * 0.6) * 0.03;
      e.mist.position.x = Math.sin(e.t * 0.35) * 0.16;
      for (const m of e.motes) {
        m.sp.position.y -= m.fallSpeed * step;
        if (m.sp.position.y < 0.08) m.sp.position.y = WALL_H - 0.1;
        const norm = m.sp.position.y / WALL_H;
        m.sp.position.x = m.bx + Math.sin(e.t * 0.9 + m.phase) * 0.12;
        m.sp.position.z = m.bz + Math.cos(e.t * 0.8 + m.phase) * 0.12;
        m.sp.material.opacity = m.maxOp * Math.sin(norm * Math.PI);
      }
      e.sfxTimer -= step;
      if (e.sfxTimer <= 0) {
        e.sfxTimer = 6.5 + Math.random() * 9.0;
        const vol = _proximityVol(camera, e.wx, e.wz, CELL * 3.5, 0.11);
        if (vol > 0.01) playIceCreakSound(vol);
      }
      break;
    }

    case 'flameZone': {
      e.t += step;
      for (const em of e.embers) {
        em.sp.position.y += em.riseSpeed * step;
        if (em.sp.position.y > WALL_H - 0.1) em.sp.position.y = 0.06;
        const norm = em.sp.position.y / WALL_H;
        em.sp.position.x = em.bx + Math.sin(e.t * 1.4 + em.phase) * 0.14;
        em.sp.position.z = em.bz + Math.cos(e.t * 1.2 + em.phase) * 0.14;
        em.sp.material.opacity = em.maxOp * Math.sin(norm * Math.PI);
      }
      if (e.sfxTimer < 500) {
        e.sfxTimer -= step;
        if (e.sfxTimer <= 0) {
          e.sfxTimer = 4.5 + Math.random() * 7.5;
          const vol = _proximityVol(camera, e.wx, e.wz, CELL * 3.5, 0.14);
          if (vol > 0.01) playEmberCrackleSound(vol);
        }
      }
      break;
    }

    case 'swampBubble': {
      e.timer += step;
      if (e.phase === 'wait') {
        e.bubble.visible = false;
        e.ring.visible = false;
        if (e.timer >= e.waitDur) {
          e.phase = 'swell';
          e.timer = 0;
        }
      } else if (e.phase === 'swell') {
        const u = Math.min(1, e.timer / 1.1);
        e.bubble.visible = true;
        e.bubble.scale.set(0.25 + u * 0.95, 0.2 + u * 0.75, 0.25 + u * 0.95);
        if (u >= 1) {
          e.bubble.visible = false;
          e.ring.visible = true;
          e.phase = 'pop';
          e.timer = 0;
          const vol = _proximityVol(camera, e.wx, e.wz, CELL * 3.2, 0.18);
          if (vol > 0.01) playSwampBubbleSound(vol);
        }
      } else {
        const u = Math.min(1, e.timer / 0.45);
        e.ring.scale.setScalar(0.3 + u * 1.1);
        e.ringMat.opacity = 0.45 * (1 - u);
        if (u >= 1) {
          e.ring.visible = false;
          e.phase = 'wait';
          e.timer = 0;
        }
      }
      break;
    }

    case 'fungalSpores': {
      e.t += step;
      for (const s of e.spores) {
        s.sp.position.x = s.bx + Math.sin(e.t * s.speed + s.phase) * 0.18;
        s.sp.position.y = s.by + Math.sin(e.t * s.speed * 0.7 + s.phase * 1.3) * 0.14;
        s.sp.position.z = s.bz + Math.cos(e.t * s.speed * 0.85 + s.phase) * 0.18;
        s.sp.material.opacity = s.maxOp * (0.55 + 0.45 * Math.sin(e.t * 1.1 + s.phase));
      }
      break;
    }

    case 'cauldron': {
      if (!e.holder.parent) return;
      e.t += step;
      for (const p of e.puffs) {
        p.age += step;
        if (p.age >= p.life) p.age -= p.life;
        const u = p.age / p.life;
        p.sp.position.set(
          p.ox + Math.sin(e.t * 1.2 + p.age) * 0.06 + p.driftX * p.age,
          p.rise * p.age,
          p.oz + Math.cos(e.t * 1.1 + p.age) * 0.06 + p.driftZ * p.age
        );
        p.sp.scale.setScalar(0.18 + u * 0.36);
        p.sp.material.opacity = p.maxOp * Math.sin(u * Math.PI);
      }
      for (const s of e.sparks) {
        s.y += s.riseSpeed * step;
        if (s.y > 0.95) s.y = 0.04;
        const u = s.y / 0.95;
        s.sp.position.set(
          Math.sin(e.t * 2.2 + s.phase) * 0.12,
          s.y,
          Math.cos(e.t * 1.9 + s.phase) * 0.12
        );
        s.sp.material.opacity = 0.75 * Math.sin(u * Math.PI);
      }
      break;
    }
  }
}

export function updateAmbientFx(dt, camera = null) {
  if (_emitters.length === 0 && _objectEmitters.length === 0) return;
  const step = Math.min(dt, 0.1);
  for (let i = 0; i < _emitters.length; i++) {
    _tickEmitter(_emitters[i], step, camera);
  }
  for (let i = 0; i < _objectEmitters.length; i++) {
    _tickEmitter(_objectEmitters[i], step, camera);
  }
}
