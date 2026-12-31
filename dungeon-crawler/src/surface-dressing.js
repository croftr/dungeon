import * as THREE from 'three';
import { asset } from './assets.js';
import { registerSwayingChain, addGrateMist } from './ambient-fx.js';
import {
  CELL,
  WALL_H,
  ROWS,
  COLS,
  dungeonMap,
  CELL_FLOOR,
  CELL_START,
  CELL_PORTCULLIS,
  CELL_BLACK_WALL,
  CELL_EXIT,
  CELL_HOLE,
  CELL_STAIRS_UP,
  CELL_CHASM,
  CELL_BRIDGE,
} from './map.js';

// ─────────────────────────────────────────────────────────────────────────────
//  SURFACE DRESSING — Subtle ceiling props (chains/hooks, roots) & floor drains
// ─────────────────────────────────────────────────────────────────────────────

export const SURFACE_DRESSING_DEFS = {
  ceilingChains: {
    model: '/items/props/surface-dressing/ceiling-chains-hooks.glb',
    surface: 'ceiling',
    targetHeight: 0.48,
    embed: 0.03,
  },
  ceilingRoots: {
    model: '/items/props/surface-dressing/ceiling-roots.glb',
    surface: 'ceiling',
    targetHeight: 0.52,
    embed: 0.04,
  },
  floorDrain: {
    model: '/items/props/surface-dressing/floor-drain-grid.glb',
    surface: 'floor',
    targetWidth: 0.62,
    heightScale: 0.30,
    embed: 0.002,
    darkBackingRadius: 0.285,
  },
};

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _templateCache = new Map();

function loadNormalizedSurfaceTemplate(loader, type) {
  if (_templateCache.has(type)) return _templateCache.get(type);
  const def = SURFACE_DRESSING_DEFS[type];
  const promise = new Promise((resolve, reject) => {
    loader.load(
      asset(def.model),
      (gltf) => {
        const model = gltf.scene;
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = false;
            child.receiveShadow = true;
            child.userData.noAO = true;
            if (child.material) {
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              mats.forEach((mat) => {
                ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'].forEach((mapName) => {
                  if (mat[mapName]) {
                    mat[mapName].magFilter = THREE.LinearFilter;
                    mat[mapName].minFilter = THREE.LinearMipmapLinearFilter;
                    mat[mapName].anisotropy = 16;
                  }
                });
              });
            }
          }
        });

        model.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);

        let scale = 1;
        if (def.targetWidth && rawSize.x > 0.001) {
          scale = def.targetWidth / Math.max(rawSize.x, rawSize.z);
        } else if (def.targetHeight && rawSize.y > 0.001) {
          scale = def.targetHeight / rawSize.y;
        }

        const inner = new THREE.Group();
        inner.add(model);
        inner.scale.set(
          scale,
          scale * (def.heightScale ?? 1),
          scale
        );
        inner.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(inner);
        const center = new THREE.Vector3();
        box.getCenter(center);

        inner.position.x -= center.x;
        inner.position.z -= center.z;

        if (def.surface === 'ceiling') {
          inner.position.y -= box.max.y - (def.embed ?? 0.03);
        } else {
          const floorLift = def.darkBackingRadius ? 0.009 : 0.0;
          inner.position.y -= box.min.y + (def.embed ?? 0.0) - floorLift;
        }

        resolve(inner);
      },
      undefined,
      (err) => {
        _templateCache.delete(type);
        reject(err);
      }
    );
  });
  _templateCache.set(type, promise);
  return promise;
}

const _drainPitMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

/**
 * Place a ceiling or floor 3D dressing prop at grid cell (row, col).
 */
export function addSurfaceDressing(parentGroup, loader, type, row, col, {
  rotY = 0,
  offsetX = 0,
  offsetZ = 0,
  scaleMult = 1,
} = {}) {
  const def = SURFACE_DRESSING_DEFS[type];
  if (!def) return null;

  const holder = new THREE.Group();
  holder.name = `surface-dressing:${type}:${row},${col}`;
  const y = def.surface === 'ceiling' ? WALL_H : 0;
  holder.position.set(col * CELL + offsetX, y, row * CELL + offsetZ);
  holder.rotation.y = rotY;
  parentGroup.add(holder);

  if (type === 'ceilingChains') {
    registerSwayingChain(holder, row, col);
  } else if (type === 'floorDrain') {
    // Thinly add subtle rising mist to ~30% of 3D floor drains
    if ((((row * 31 + col * 17) ^ 0x5a) & 7) < 2) {
      addGrateMist(parentGroup, [[row, col]]);
    }
  }

  if (def.darkBackingRadius) {
    const pitGeo = new THREE.CircleGeometry(def.darkBackingRadius * scaleMult, 24);
    const pit = new THREE.Mesh(pitGeo, _drainPitMat);
    pit.rotation.x = -Math.PI / 2;
    pit.position.y = 0.008;
    pit.userData.noAO = true;
    holder.add(pit);
  }

  loadNormalizedSurfaceTemplate(loader, type)
    .then((template) => {
      if (!holder.parent) return;
      const clone = template.clone(true);
      if (scaleMult !== 1) clone.scale.multiplyScalar(scaleMult);
      holder.add(clone);
    })
    .catch(() => {});

  return holder;
}

// ─────────────────────────────────────────────────────────────────────────────
//  SPARSE DUNGEON-WIDE CEILING & FLOOR-DRAIN DRESSING PLACER
// ─────────────────────────────────────────────────────────────────────────────

function _isValidSurfaceCell(r, c) {
  if (r < 1 || r >= ROWS - 1 || c < 1 || c >= COLS - 1) return false;
  const v = dungeonMap[r][c];
  if (v !== CELL_FLOOR && v !== CELL_START) return false;
  const neighbors = [
    dungeonMap[r - 1][c],
    dungeonMap[r + 1][c],
    dungeonMap[r][c - 1],
    dungeonMap[r][c + 1],
  ];
  for (const n of neighbors) {
    if (
      n === CELL_PORTCULLIS ||
      n === CELL_BLACK_WALL ||
      n === CELL_EXIT ||
      n === CELL_HOLE ||
      n === CELL_STAIRS_UP ||
      n === CELL_CHASM ||
      n === CELL_BRIDGE
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Sparingly disperse ceiling chains/hooks, ceiling roots, and very sparse
 * floor drain grates across Levels 0–5.
 */
export function populateLevelSurfaceDressing(parentGroup, loader, level, { occupiedCells = null } = {}) {
  if (level < 0 || level > 5) return;

  const rng = mulberry32(0xc31117 ^ (level * 0x85ebca6b));

  // Snapshot existing synchronous objects so floor drains never clip chests/traps/torches
  const existingPositions = [];
  for (const child of parentGroup.children) {
    if (child.position) {
      existingPositions.push({ x: child.position.x, z: child.position.z });
    }
  }

  const candidates = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (!_isValidSurfaceCell(r, c)) continue;
      if (occupiedCells && occupiedCells.has(`${r},${c}`)) continue;
      if (dungeonMap[r][c] === CELL_START) continue;
      candidates.push({ r, c });
    }
  }

  // Deterministic Fisher-Yates shuffle for even spatial distribution
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  // ── PASS 1: Sparse ceiling chains/hooks & ceiling roots (~4.2+ tiles apart)
  const placedCeiling = [];
  const MIN_CEIL_DIST_SQ = (CELL * 4.2) ** 2;

  for (const { r, c } of candidates) {
    const wx = c * CELL;
    const wz = r * CELL;

    let tooClose = false;
    for (const p of placedCeiling) {
      const dx = p.x - wx;
      const dz = p.z - wz;
      if (dx * dx + dz * dz < MIN_CEIL_DIST_SQ) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const chance = level === 0 ? 0.18 : 0.24;
    if (rng() >= chance) continue;

    const type = rng() < 0.52 ? 'ceilingChains' : 'ceilingRoots';
    const offsetX = (rng() - 0.5) * 0.45;
    const offsetZ = (rng() - 0.5) * 0.45;
    const rotY = rng() * Math.PI * 2;
    const scaleMult = 0.88 + rng() * 0.24;

    addSurfaceDressing(parentGroup, loader, type, r, c, {
      rotY,
      offsetX,
      offsetZ,
      scaleMult,
    });
    placedCeiling.push({ x: wx, z: wz });
  }

  // ── PASS 2: Rare floor iron drain grates (Levels 1–5 only, never in Level 0)
  if (level > 0) {
    const placedDrains = [];
    const MIN_DRAIN_DIST_SQ = (CELL * 8.0) ** 2;
    const MAX_DRAINS_PER_LEVEL = 4;

    for (const { r, c } of candidates) {
      if (placedDrains.length >= MAX_DRAINS_PER_LEVEL) break;
      const wx = c * CELL;
      const wz = r * CELL;

      // Keep clear of existing floor objects (crystals, torches, traps, NPCs)
      let nearExisting = false;
      for (const ep of existingPositions) {
        const dx = ep.x - wx;
        const dz = ep.z - wz;
        if (dx * dx + dz * dz < 1.35 * 1.35) {
          nearExisting = true;
          break;
        }
      }
      if (nearExisting) continue;

      let tooClose = false;
      for (const p of placedDrains) {
        const dx = p.x - wx;
        const dz = p.z - wz;
        if (dx * dx + dz * dz < MIN_DRAIN_DIST_SQ) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // Quite rare (~6% of widely spaced cells, capped at 4 per level)
      if (rng() >= 0.06) continue;

      addSurfaceDressing(parentGroup, loader, 'floorDrain', r, c, {
        rotY: rng() * Math.PI * 2,
        offsetX: (rng() - 0.5) * 0.28,
        offsetZ: (rng() - 0.5) * 0.28,
        scaleMult: 0.90 + rng() * 0.20,
      });
      placedDrains.push({ x: wx, z: wz });
    }
  }
}
