// ─────────────────────────────────────────────────────────────────────────────
//  3D GLOWING SLASH TRAIL
//
//  A bright arc of light that sweeps diagonally across the viewport.
//  No weapon model — just a glowing ribbon trail.  Parented to the camera.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { Tween, Easing } from '@tweenjs/tween.js';
import { tweenGroup } from './player.js';

let _camera = null;
const _trailPool = [];
const _shieldPool = [];

const TRAIL_POOL_SIZE = 4;    // supports rapid dual-wield & multi-member overlapping slashes
const SHIELD_POOL_SIZE = 2;

const TRAIL_DURATION = 250;   // ms — quick slash
const TRAIL_SEGMENTS = 16;    // ribbon subdivisions
const TRAIL_WIDTH = 0.008;    // half-width — thin like a blade cut

// Slash arc control points (camera-local space)
// Tight arc across the centre of the screen, Grimrock-style
// 'left' party column (indices 0,2) — slash from upper-left to lower-right
const ARC_START_L = new THREE.Vector3(-0.18, 0.14, -0.45);
const ARC_MID_L   = new THREE.Vector3(0.02, 0.0, -0.4);
const ARC_END_L   = new THREE.Vector3(0.2, -0.16, -0.45);
// 'right' party column (indices 1,3) — slash from upper-right to lower-left
const ARC_START_R = new THREE.Vector3(0.18, 0.14, -0.45);
const ARC_MID_R   = new THREE.Vector3(-0.02, 0.0, -0.4);
const ARC_END_R   = new THREE.Vector3(-0.2, -0.16, -0.45);

// Heavy overhead crush arc for BASH (maces, hammers, clubs)
const BASH_START = new THREE.Vector3(-0.04, 0.22, -0.45);
const BASH_MID   = new THREE.Vector3( 0.0,  0.02, -0.38);
const BASH_END   = new THREE.Vector3( 0.04, -0.22, -0.45);
const BASH_WIDTH = 0.026;

// Snappy horizontal jab arc for PUNCH (bare fists)
const PUNCH_START = new THREE.Vector3(-0.14, -0.05, -0.46);
const PUNCH_MID   = new THREE.Vector3( 0.0,   0.01, -0.37);
const PUNCH_END   = new THREE.Vector3( 0.12,  0.03, -0.44);
const PUNCH_WIDTH = 0.018;

// Shield bash arc — diagonal upward swipe from hand side toward centre
// x-offset gets mirrored per hand so left shield comes from left, right from right
const SHIELD_START = new THREE.Vector3(-0.10, -0.20, -0.45);
const SHIELD_MID   = new THREE.Vector3(-0.01, -0.05, -0.40);
const SHIELD_END   = new THREE.Vector3( 0.03,  0.06, -0.45);
const SHIELD_WIDTH = 0.045;   // smaller than before

/** Quadratic bezier sample */
function bezier(a, b, c, t) {
  const s = 1 - t;
  return new THREE.Vector3(
    s * s * a.x + 2 * s * t * b.x + t * t * c.x,
    s * s * a.y + 2 * s * t * b.y + t * t * c.y,
    s * s * a.z + 2 * s * t * b.z + t * t * c.z,
  );
}

/** Build the ribbon geometry (positions + UVs), initially all at origin */
function createTrailGeometry() {
  const verts = TRAIL_SEGMENTS * 2;
  const positions = new Float32Array(verts * 3);
  const uvs = new Float32Array(verts * 2);
  const indices = [];

  for (let i = 0; i < TRAIL_SEGMENTS; i++) {
    const u = i / (TRAIL_SEGMENTS - 1);
    // Two verts per segment (top/bottom of ribbon)
    uvs[i * 4]     = u;  uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;  uvs[i * 4 + 3] = 1;

    if (i < TRAIL_SEGMENTS - 1) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function _createPoolSlot(camera) {
  const geo = createTrailGeometry();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffcc,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthTest: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 998;
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  camera.add(mesh);
  return { mesh, animating: false, tween: null };
}

/**
 * @param {THREE.Camera} camera
 */
export function initSlashTrail(camera) {
  _camera = camera;
  _trailPool.length = 0;
  _shieldPool.length = 0;

  for (let i = 0; i < TRAIL_POOL_SIZE; i++) {
    _trailPool.push(_createPoolSlot(camera));
  }
  for (let i = 0; i < SHIELD_POOL_SIZE; i++) {
    _shieldPool.push(_createPoolSlot(camera));
  }
}

// Default trail tints. Used when no element override is supplied.
const DEFAULT_TRAIL_COLOR = 0xffffcc;
const DEFAULT_BASH_COLOR  = 0xffd27a;
const DEFAULT_PUNCH_COLOR = 0xffe4a8;

/**
 * Play the slash/bash/punch trail effect (pooled so dual-wield & multi-member swings overlap cleanly).
 * @param {'left'|'right'} hand — mirrors the arc for right-hand attacks
 * @param {number} memberIndex — party member index (0-3), used to pick arc direction
 * @param {number|null} colorHex — optional Three.js color (e.g. 0xe84a1f for fire).
 * @param {'swipe'|'bash'|'punch'} style — visual arc shape & thickness
 */
export function playSlashTrail(hand = 'left', memberIndex = 0, colorHex = null, style = 'swipe') {
  if (!_trailPool.length) return;
  const slot = _trailPool.find(s => !s.animating) ?? _trailPool[0];
  if (slot.tween) {
    slot.tween.stop();
    slot.tween = null;
  }
  slot.animating = true;

  const mesh = slot.mesh;
  const defaultTint = style === 'bash'
    ? DEFAULT_BASH_COLOR
    : style === 'punch'
      ? DEFAULT_PUNCH_COLOR
      : DEFAULT_TRAIL_COLOR;
  mesh.material.color.setHex(colorHex ?? defaultTint);

  // Party column: indices 0,2 = left column, 1,3 = right column
  const rightColumn = memberIndex % 2 === 1;
  const mirror = hand === 'right' ? -1 : 1;
  const side = (rightColumn ? -1 : 1) * mirror;

  let arcStart, arcMid, arcEnd, width, duration;
  if (style === 'bash') {
    arcStart = BASH_START;
    arcMid   = BASH_MID;
    arcEnd   = BASH_END;
    width    = BASH_WIDTH;
    duration = 280;
  } else if (style === 'punch') {
    arcStart = PUNCH_START;
    arcMid   = PUNCH_MID;
    arcEnd   = PUNCH_END;
    width    = PUNCH_WIDTH;
    duration = 180;
  } else {
    arcStart = rightColumn ? ARC_START_R : ARC_START_L;
    arcMid   = rightColumn ? ARC_MID_R   : ARC_MID_L;
    arcEnd   = rightColumn ? ARC_END_R   : ARC_END_L;
    width    = TRAIL_WIDTH;
    duration = TRAIL_DURATION;
  }

  mesh.visible = true;

  // Pre-compute the full arc path (mirrored for hand/column)
  const xMult = style === 'swipe' ? mirror : side;
  const start = new THREE.Vector3(arcStart.x * xMult, arcStart.y, arcStart.z);
  const mid   = new THREE.Vector3(arcMid.x * xMult, arcMid.y, arcMid.z);
  const end   = new THREE.Vector3(arcEnd.x * xMult, arcEnd.y, arcEnd.z);

  const up = new THREE.Vector3(0, 0, 1);
  const posAttr = mesh.geometry.getAttribute('position');
  const obj = { t: 0 };

  slot.tween = new Tween(obj, tweenGroup)
    .to({ t: 1 }, duration)
    .easing(Easing.Cubic.Out)
    .onUpdate(() => {
      const progress = obj.t;

      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const segT = i / (TRAIL_SEGMENTS - 1);
        const trailT = segT * progress;
        const pt = bezier(start, mid, end, trailT);

        const tangent = bezier(start, mid, end, Math.min(trailT + 0.01, 1))
          .sub(bezier(start, mid, end, Math.max(trailT - 0.01, 0)))
          .normalize();
        const perp = new THREE.Vector3().crossVectors(tangent, up).normalize();

        // Bash swells heavier toward the impact head; swipe/punch taper cleanly
        const taper = style === 'bash'
          ? (Math.pow(segT, 0.5) * (1 - segT * 0.18)) * width
          : Math.sin(segT * Math.PI) * width;

        const i2 = i * 2;
        posAttr.setXYZ(i2,     pt.x + perp.x * taper, pt.y + perp.y * taper, pt.z + perp.z * taper);
        posAttr.setXYZ(i2 + 1, pt.x - perp.x * taper, pt.y - perp.y * taper, pt.z - perp.z * taper);
      }

      posAttr.needsUpdate = true;
      mesh.material.opacity = 0.9 * (1 - progress * 0.6);
    })
    .onComplete(() => {
      mesh.visible = false;
      mesh.material.opacity = 0.9;
      slot.animating = false;
      slot.tween = null;
    })
    .start();
}

/**
 * Play a chunky shield bash trail — rises from bottom to mid-screen.
 * @param {'left'|'right'} hand
 * @param {number} memberIndex — party member index (0-3); right column (1,3) mirrors the arc
 */
export function playShieldTrail(hand = 'left', memberIndex = 0) {
  if (!_shieldPool.length) return;
  const slot = _shieldPool.find(s => !s.animating) ?? _shieldPool[0];
  if (slot.tween) {
    slot.tween.stop();
    slot.tween = null;
  }
  slot.animating = true;

  const mesh = slot.mesh;
  const rightColumn = memberIndex % 2 === 1;
  const side = rightColumn ? -1 : 1;

  mesh.visible = true;

  const start = new THREE.Vector3(SHIELD_START.x * side, SHIELD_START.y, SHIELD_START.z);
  const mid   = new THREE.Vector3(SHIELD_MID.x * side,   SHIELD_MID.y,   SHIELD_MID.z);
  const end   = new THREE.Vector3(SHIELD_END.x * side,   SHIELD_END.y,   SHIELD_END.z);

  const up = new THREE.Vector3(0, 0, 1);
  const posAttr = mesh.geometry.getAttribute('position');
  const obj = { t: 0 };

  slot.tween = new Tween(obj, tweenGroup)
    .to({ t: 1 }, TRAIL_DURATION)
    .easing(Easing.Cubic.Out)
    .onUpdate(() => {
      const progress = obj.t;

      for (let i = 0; i < TRAIL_SEGMENTS; i++) {
        const segT = i / (TRAIL_SEGMENTS - 1);
        const trailT = segT * progress;
        const pt = bezier(start, mid, end, trailT);

        const tangent = bezier(start, mid, end, Math.min(trailT + 0.01, 1))
          .sub(bezier(start, mid, end, Math.max(trailT - 0.01, 0)))
          .normalize();
        const perp = new THREE.Vector3().crossVectors(tangent, up).normalize();

        const grow = Math.pow(segT, 0.55);
        const trimTip = 1 - segT * 0.12;
        const taper = grow * trimTip * SHIELD_WIDTH;

        const i2 = i * 2;
        posAttr.setXYZ(i2,     pt.x + perp.x * taper, pt.y + perp.y * taper, pt.z + perp.z * taper);
        posAttr.setXYZ(i2 + 1, pt.x - perp.x * taper, pt.y - perp.y * taper, pt.z - perp.z * taper);
      }

      posAttr.needsUpdate = true;
      mesh.material.opacity = 0.9 * (1 - progress * 0.6);
    })
    .onComplete(() => {
      mesh.visible = false;
      mesh.material.opacity = 0.9;
      slot.animating = false;
      slot.tween = null;
    })
    .start();
}
