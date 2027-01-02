import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
//  POINT LIGHT POOL
//
//  Three.js forward rendering evaluates EVERY PointLight in the scene in the
//  fragment shader of every PBR mesh, and adding/removing a PointLight changes
//  NUM_POINT_LIGHTS which forces GLSL shader recompiles (causing frame hitches).
//
//  This module keeps a fixed pool of real THREE.PointLights permanently mounted
//  in the scene:
//    - STATIC_POOL_SIZE  real lights assigned every frame to the nearest active
//                        VirtualPointLights around the camera.
//    - DYNAMIC_POOL_SIZE real lights leased for transient combat/spell flashes
//                        (never added/removed from the scene).
//
//  Result: NUM_POINT_LIGHTS stays constant across the entire game (zero shader
//  recompiles during gameplay or async GLB loads) and per-pixel PBR cost is
//  strictly bounded regardless of how many torches/elemental tiles/alcoves a
//  level contains.
// ─────────────────────────────────────────────────────────────────────────────

const STATIC_POOL_SIZE = 8;
const DYNAMIC_POOL_SIZE = 3;
const MAX_ACTIVE_DIST_SQ = 18 * 18; // well beyond max fogFar (14)

let _scene = null;
const _staticPool = [];
const _dynamicPool = []; // { light, inUse, leaseTime }
const _virtualLights = new Set();

// Pre-allocated scratch buffers for zero-GC per-frame selection
const _tmpPos = new THREE.Vector3();
const _topEntries = Array.from({ length: STATIC_POOL_SIZE }, () => ({
  vl: null,
  distSq: Infinity,
  x: 0,
  y: 0,
  z: 0,
}));

export class VirtualPointLight extends THREE.Object3D {
  constructor(color = 0xffffff, intensity = 1, distance = 0, decay = 2) {
    super();
    this.isVirtualPointLight = true;
    this.color = new THREE.Color(color);
    this.intensity = intensity;
    this.distance = distance;
    this.decay = decay;
  }

  dispose() {
    this.intensity = 0;
    _virtualLights.delete(this);
    if (this.parent) this.parent.remove(this);
  }
}

export function initLightPool(scene) {
  if (_scene === scene && _staticPool.length > 0) return;
  _scene = scene;
  _staticPool.length = 0;
  _dynamicPool.length = 0;

  for (let i = 0; i < STATIC_POOL_SIZE; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 1, 2);
    light.position.set(0, -999, 0);
    scene.add(light);
    _staticPool.push(light);
  }

  for (let i = 0; i < DYNAMIC_POOL_SIZE; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 1, 2);
    light.position.set(0, -999, 0);
    scene.add(light);
    _dynamicPool.push({ light, inUse: false, leaseTime: 0 });
  }
}

export function createVirtualPointLight(color = 0xffffff, intensity = 1, distance = 0, decay = 2) {
  const vl = new VirtualPointLight(color, intensity, distance, decay);
  _virtualLights.add(vl);
  return vl;
}

function _isAttachedToScene(obj) {
  if (!_scene) return false;
  let p = obj.parent;
  while (p) {
    if (p === _scene) return true;
    if (!p.visible) return false;
    p = p.parent;
  }
  return false;
}

/**
 * Remove any VirtualPointLights whose parent chain is no longer mounted in
 * the active scene (e.g. after tearing down a level's objects/elemental floors).
 */
export function pruneDetachedVirtualLights() {
  if (!_scene) return;
  for (const vl of _virtualLights) {
    let p = vl.parent;
    let attached = false;
    while (p) {
      if (p === _scene) {
        attached = true;
        break;
      }
      p = p.parent;
    }
    if (!attached) {
      _virtualLights.delete(vl);
    }
  }
}

/**
 * Lease a pre-mounted PointLight for transient VFX (spell bolts, crit flashes,
 * despawn flashes). Never modifies scene light count.
 */
export function acquireDynamicLight(color = 0xffffff, intensity = 1, distance = 6, decay = 2) {
  if (_dynamicPool.length === 0) {
    // Fallback if called before initLightPool
    return new THREE.PointLight(color, intensity, distance, decay);
  }

  let chosen = null;
  for (let i = 0; i < _dynamicPool.length; i++) {
    if (!_dynamicPool[i].inUse) {
      chosen = _dynamicPool[i];
      break;
    }
  }
  if (!chosen) {
    // All slots busy — steal the oldest active slot rather than adding a new light
    chosen = _dynamicPool[0];
    for (let i = 1; i < _dynamicPool.length; i++) {
      if (_dynamicPool[i].leaseTime < chosen.leaseTime) {
        chosen = _dynamicPool[i];
      }
    }
  }

  chosen.inUse = true;
  chosen.leaseTime = performance.now();
  const l = chosen.light;
  l.color.set(color);
  l.intensity = intensity;
  l.distance = distance;
  l.decay = decay;
  return l;
}

export function releaseDynamicLight(light) {
  if (!light) return;
  for (let i = 0; i < _dynamicPool.length; i++) {
    if (_dynamicPool[i].light === light) {
      _dynamicPool[i].inUse = false;
      light.intensity = 0;
      light.position.set(0, -999, 0);
      return;
    }
  }
  // Fallback for non-pooled light
  light.intensity = 0;
  if (light.parent) light.parent.remove(light);
}

/**
 * Assign the nearest active VirtualPointLights to the fixed real PointLight pool.
 * Call once per frame before renderScene().
 */
export function updateLightPool(camera) {
  if (_staticPool.length === 0 || !camera) return;

  const camX = camera.position.x;
  const camY = camera.position.y;
  const camZ = camera.position.z;

  let count = 0;

  for (const vl of _virtualLights) {
    if (!vl.visible || vl.intensity <= 0.001) continue;
    if (!_isAttachedToScene(vl)) continue;

    let wx, wy, wz;
    if (vl.parent === _scene) {
      wx = vl.position.x;
      wy = vl.position.y;
      wz = vl.position.z;
    } else {
      vl.getWorldPosition(_tmpPos);
      wx = _tmpPos.x;
      wy = _tmpPos.y;
      wz = _tmpPos.z;
    }

    const dx = wx - camX;
    const dy = wy - camY;
    const dz = wz - camZ;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq > MAX_ACTIVE_DIST_SQ) continue;

    // Insertion into fixed-size top-K closest list
    if (count < STATIC_POOL_SIZE) {
      let idx = count;
      while (idx > 0 && _topEntries[idx - 1].distSq > distSq) {
        const prev = _topEntries[idx - 1];
        const curr = _topEntries[idx];
        curr.vl = prev.vl;
        curr.distSq = prev.distSq;
        curr.x = prev.x;
        curr.y = prev.y;
        curr.z = prev.z;
        idx--;
      }
      const slot = _topEntries[idx];
      slot.vl = vl;
      slot.distSq = distSq;
      slot.x = wx;
      slot.y = wy;
      slot.z = wz;
      count++;
    } else if (distSq < _topEntries[STATIC_POOL_SIZE - 1].distSq) {
      let idx = STATIC_POOL_SIZE - 1;
      while (idx > 0 && _topEntries[idx - 1].distSq > distSq) {
        const prev = _topEntries[idx - 1];
        const curr = _topEntries[idx];
        curr.vl = prev.vl;
        curr.distSq = prev.distSq;
        curr.x = prev.x;
        curr.y = prev.y;
        curr.z = prev.z;
        idx--;
      }
      const slot = _topEntries[idx];
      slot.vl = vl;
      slot.distSq = distSq;
      slot.x = wx;
      slot.y = wy;
      slot.z = wz;
    }
  }

  for (let i = 0; i < count; i++) {
    const entry = _topEntries[i];
    const real = _staticPool[i];
    const vl = entry.vl;
    real.position.set(entry.x, entry.y, entry.z);
    real.color.copy(vl.color);
    real.intensity = vl.intensity;
    real.distance = vl.distance;
    real.decay = vl.decay;
  }

  for (let i = count; i < STATIC_POOL_SIZE; i++) {
    const real = _staticPool[i];
    if (real.intensity !== 0) {
      real.intensity = 0;
      real.position.set(0, -999, 0);
    }
  }
}
