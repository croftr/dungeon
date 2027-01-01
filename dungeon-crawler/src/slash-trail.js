// ─────────────────────────────────────────────────────────────────────────────
//  3D GLOWING SLASH TRAIL
//
//  A bright arc of light that sweeps diagonally across the viewport.
//  No weapon model — just a glowing ribbon trail.  Parented to the camera.
// ─────────────────────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { Tween, Easing } from '@tweenjs/tween.js';
import { tweenGroup } from './player.js';
import { initSwordSwing, playSwordSwing, playShieldBash } from './sword-swing.js';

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
  initSwordSwing(camera);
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
export function playSlashTrail(hand = 'left', memberIndex = 0, colorHex = null, style = 'swipe', weaponDef = null, opts = null) {
  playSwordSwing(hand, memberIndex, colorHex, style, weaponDef, opts);
}

/**
 * Play a chunky shield bash trail — rises from bottom to mid-screen.
 * @param {'left'|'right'} hand
 * @param {number} memberIndex — party member index (0-3); right column (1,3) mirrors the arc
 * @param {object|null} [opts] — optional weapon-skill empowerment options
 * @param {object|null} [weaponDef] — shield item definition (used for `shieldShape`)
 */
export function playShieldTrail(hand = 'left', memberIndex = 0, opts = null, weaponDef = null) {
  playShieldBash(hand, memberIndex, opts, weaponDef);
}
