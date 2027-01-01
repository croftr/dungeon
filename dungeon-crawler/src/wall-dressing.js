import * as THREE from 'three';
import { asset } from './assets.js';
import {
  CELL,
  WALL_H,
  ROWS,
  COLS,
  dungeonMap,
  CELL_WALL,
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
import { addWallTorch } from './levels/sanctuary-threshold.js';

// ─────────────────────────────────────────────────────────────────────────────
//  WALL DRESSING — Modular 3D architectural props mounted flush on wall faces
// ─────────────────────────────────────────────────────────────────────────────

export const WALL_DRESSING_DEFS = {
  pilaster: {
    model: '/items/props/wall-dressing/stone-pilaster.glb',
    targetHeight: WALL_H + 0.02,
    anchorY: 'floor',
    mountY: 0,
    embedFraction: 0.50,
  },
  pilasterDamaged: {
    model: '/items/props/wall-dressing/stone-pilaster-damaged.glb',
    targetHeight: WALL_H + 0.02,
    anchorY: 'floor',
    mountY: 0,
    embedFraction: 0.50,
  },
  rubble: {
    model: '/items/props/wall-dressing/wall-rubble.glb',
    targetHeight: 0.38,
    anchorY: 'floor',
    mountY: 0,
    embedFraction: 0.38,
  },
  grate: {
    model: '/items/props/wall-dressing/iron-grate.glb',
    targetHeight: 0.72,
    rotX: Math.PI / 2,
    anchorY: 'center',
    mountY: 0.58,
    embedFraction: 0.45,
  },
  grateThin: {
    model: '/items/props/wall-dressing/iron-grate-thin.glb',
    targetHeight: 0.68,
    depthScale: 0.55,
    anchorY: 'center',
    mountY: 0.68,
    embedFraction: 0.30,
  },
  chains: {
    model: '/items/props/wall-dressing/wall-chains.glb',
    targetHeight: 1.25,
    anchorY: 'top',
    mountY: 1.76,
    embedFraction: 0.25,
  },
  roots: {
    model: '/items/props/wall-dressing/wall-roots.glb',
    targetHeight: 1.50,
    depthScale: 0.22,
    anchorY: 'floor',
    mountY: 0,
    embedFraction: 0.28,
  },
  banner: {
    model: '/items/props/wall-dressing/wall-banner.glb',
    targetHeight: 1.38,
    anchorY: 'top',
    mountY: 1.84,
    embedFraction: 0.12,
  },
};

const FACE_CONFIG = {
  north: { dx: 0, dz: -0.5 * CELL, rotY: 0, dr: -1, dc: 0 },
  south: { dx: 0, dz: 0.5 * CELL, rotY: Math.PI, dr: 1, dc: 0 },
  west: { dx: -0.5 * CELL, dz: 0, rotY: Math.PI / 2, dr: 0, dc: -1 },
  east: { dx: 0.5 * CELL, dz: 0, rotY: -Math.PI / 2, dr: 0, dc: 1 },
};

const FACES = ['north', 'south', 'west', 'east'];

/** Seeded deterministic PRNG (mulberry32). */
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cache each normalized GLB template once so spawning 60-100 props per level is instant.
const _templateCache = new Map();

function loadNormalizedTemplate(loader, type) {
  if (_templateCache.has(type)) return _templateCache.get(type);
  const def = WALL_DRESSING_DEFS[type];
  const promise = new Promise((resolve, reject) => {
    loader.load(
      asset(def.model),
      (gltf) => {
        const model = gltf.scene;
        if (def.rotX) model.rotation.x = def.rotX;
        if (def.rotZ) model.rotation.z = def.rotZ;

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
        const uniformScale = rawSize.y > 0.001 ? def.targetHeight / rawSize.y : 1;

        const inner = new THREE.Group();
        inner.add(model);
        inner.scale.set(
          uniformScale,
          uniformScale,
          uniformScale * (def.depthScale ?? 1)
        );
        inner.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(inner);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        inner.position.x -= center.x;
        if (def.anchorY === 'floor') {
          inner.position.y -= box.min.y;
        } else if (def.anchorY === 'top') {
          inner.position.y -= box.max.y;
        } else {
          inner.position.y -= center.y;
        }

        const embed = def.embedFraction ?? 0.1;
        inner.position.z -= box.min.z + size.z * embed;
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

/**
 * Mount a single 3D wall-dressing prop flush against a wall face bordering floor cell (row, col).
 */
export function addWallDressing(parentGroup, loader, type, row, col, face, overrides = {}) {
  const def = WALL_DRESSING_DEFS[type];
  const fCfg = FACE_CONFIG[face];
  if (!def || !fCfg) return null;

  const holder = new THREE.Group();
  holder.name = `wall-dressing:${type}:${row},${col}:${face}`;
  holder.position.set(
    col * CELL + fCfg.dx,
    overrides.mountY ?? def.mountY ?? 0,
    row * CELL + fCfg.dz
  );
  holder.rotation.y = fCfg.rotY;
  parentGroup.add(holder);

  loadNormalizedTemplate(loader, type)
    .then((template) => {
      // Skip if level was torn down while loading
      if (!holder.parent) return;
      const clone = template.clone(true);
      if (overrides.lateralOffset) clone.position.x += overrides.lateralOffset;
      if (overrides.scaleMult) clone.scale.multiplyScalar(overrides.scaleMult);
      holder.add(clone);
    })
    .catch(() => {});

  return holder;
}

// ─────────────────────────────────────────────────────────────────────────────
//  AUTOMATIC DUNGEON-WIDE WALL-DRESSING PLACER
// ─────────────────────────────────────────────────────────────────────────────

function _isWalkableFloor(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  const v = dungeonMap[r][c];
  return v === CELL_FLOOR || v === CELL_START;
}

function _isSolidWall(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  return dungeonMap[r][c] === CELL_WALL;
}

function _isSpecialCell(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
  const v = dungeonMap[r][c];
  return (
    v === CELL_PORTCULLIS ||
    v === CELL_BLACK_WALL ||
    v === CELL_EXIT ||
    v === CELL_HOLE ||
    v === CELL_STAIRS_UP ||
    v === CELL_CHASM ||
    v === CELL_BRIDGE
  );
}

/**
 * Measure the length of a straight 1-tile-wide corridor passing through (r, c)
 * along either the N-S ('ns') or E-W ('ew') axis.
 */
function _measureCorridorRun(r, c, axis) {
  const dr = axis === 'ns' ? 1 : 0;
  const dc = axis === 'ew' ? 1 : 0;
  const perpDr = axis === 'ns' ? 0 : 1;
  const perpDc = axis === 'ew' ? 0 : 1;

  const isCorridorCell = (rr, cc) =>
    _isWalkableFloor(rr, cc) &&
    _isSolidWall(rr - perpDr, cc - perpDc) &&
    _isSolidWall(rr + perpDr, cc + perpDc);

  let len = 1;
  for (let step = 1; step <= 16; step++) {
    if (isCorridorCell(r + dr * step, c + dc * step)) len++;
    else break;
  }
  for (let step = 1; step <= 16; step++) {
    if (isCorridorCell(r - dr * step, c - dc * step)) len++;
    else break;
  }
  return len;
}

/**
 * Measure how many consecutive wall faces run along the same wall line (so long
 * room walls and corridors get rhythmic pilasters + rich wall bays).
 */
function _measureWallSpan(r, c, face) {
  const isHoriz = face === 'north' || face === 'south';
  const dr = isHoriz ? 0 : 1;
  const dc = isHoriz ? 1 : 0;
  const fCfg = FACE_CONFIG[face];

  const hasWall = (rr, cc) =>
    _isWalkableFloor(rr, cc) && _isSolidWall(rr + fCfg.dr, cc + fCfg.dc);

  let span = 1;
  let indexFromStart = 0;
  for (let step = 1; step <= 20; step++) {
    if (hasWall(r - dr * step, c - dc * step)) {
      span++;
      indexFromStart++;
    } else break;
  }
  for (let step = 1; step <= 20; step++) {
    if (hasWall(r + dr * step, c + dc * step)) span++;
    else break;
  }
  return { span, indexFromStart };
}

/** Count walkable floor cells in the 3×3 neighborhood around (r, c) (max 9). */
function _roomOpenness(r, c) {
  let count = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (_isWalkableFloor(r + dr, c + dc)) count++;
    }
  }
  return count;
}

// Known wall-hugging objects in Level 0 that load asynchronously into `group`
// (so their meshes aren't in `group.children` yet at synchronous placement time).
const LEVEL0_RESERVED_FACES = new Set([
  // Starter room: stash (10,13 east), crystal shrine (12,13 east), portals (13,11..13 south),
  // Aldous Vane + lectern (9,9 north & west, 9,10 north), dev buttons & gate
  '10,13:east',
  '12,13:east',
  '13,11:south',
  '13,12:south',
  '13,13:south',
  '9,9:north',
  '9,9:west',
  '9,10:north',
  '12,9:west',
  '11,10:east',
  '9,13:east',
  // East merchant room: quartermaster + rack (9,23 east), collapsed entrance (11,23 east),
  // stance NPC + shelf (12,23 & 13,23 east), apothecary + stand (14,17 south),
  // alchemy workshop (14,19 south), hero door (14,21 south), torch (14,22 south),
  // anvil (7,19 north), training console (7,22 north), Barnaby (7,17 north & west)
  '9,23:east',
  '11,23:east',
  '12,23:east',
  '13,23:east',
  '14,17:south',
  '14,19:south',
  '14,21:south',
  '14,22:south',
  '7,19:north',
  '7,22:north',
  '7,17:north',
  '7,17:west',
]);

/**
 * Automatically and deterministically disperse the 7 wall-dressing props +
 * occasional flickering wall torches across the current level.
 *
 * Placement priorities:
 *   1. Dead ends: guaranteed focal piece on the end wall (never a blank wall).
 *   2. Long corridors & large rooms: rhythmic stone pilasters along long wall
 *      spans + liberal mix of chains, grates, thin grates, banners, roots,
 *      rubble, and occasional flickering wall torches.
 *   3. Corners & shorter walls: lighter scatter so the whole dungeon feels alive.
 *
 * Skips any wall face near existing level objects (buttons, portals, chests,
 * doors, NPCs, portcullises, shrines) and avoids repeating the same prop type
 * on adjacent faces.
 */
export function populateLevelWallDressing(parentGroup, loader, level, { occupiedCells = null } = {}) {
  // Only dress main dungeon levels (0–5); skip arena (99), trials (50), and
  // special pocket realms (Crow/Flame/Ice) which have their own custom themes.
  if (level < 0 || level > 5) return;

  const rng = mulberry32(0x57a11d ^ (level * 0x9e3779b1));
  const pilasterRng = mulberry32(0x7011a57e ^ (level * 0x9e3779b1));

  // Snapshot positions of already-spawned synchronous objects (wall buttons,
  // portcullises, sanctuary thresholds, torches, etc.) so we never clip them.
  const existingPositions = [];
  for (const child of parentGroup.children) {
    if (child.position) {
      existingPositions.push({ x: child.position.x, z: child.position.z });
    }
  }

  const reservedFaces = level === 0 ? LEVEL0_RESERVED_FACES : null;

  const isFaceClear = (r, c, face) => {
    if (reservedFaces && reservedFaces.has(`${r},${c}:${face}`)) return false;
    if (occupiedCells && occupiedCells.has(`${r},${c}`)) return false;
    // Skip cells directly touching special structural cells (doors, portcullises, stairs, holes, chasms)
    if (
      _isSpecialCell(r - 1, c) ||
      _isSpecialCell(r + 1, c) ||
      _isSpecialCell(r, c - 1) ||
      _isSpecialCell(r, c + 1)
    ) {
      return false;
    }

    const fCfg = FACE_CONFIG[face];
    const wx = c * CELL + fCfg.dx;
    const wz = r * CELL + fCfg.dz;
    for (const p of existingPositions) {
      const dx = p.x - wx;
      const dz = p.z - wz;
      if (dx * dx + dz * dz < 1.35 * 1.35) return false;
    }
    return true;
  };

  // Track placed features so walls stay sparse & breathable, and cap PointLight torches
  const placed = []; // { x, z, type }
  const placedFaces = new Set();
  const torchPositions = [];
  const MAX_LIT_TORCHES = level === 0 ? 3 : 6;
  const MIN_TORCH_DIST_SQ = (CELL * 5.0) ** 2;
  const MIN_FEATURE_DIST = level === 0 ? CELL * 3.0 : CELL * 3.2;

  const canPlaceTorch = (wx, wz) => {
    if (torchPositions.length >= MAX_LIT_TORCHES) return false;
    for (const tp of torchPositions) {
      const dx = tp.x - wx;
      const dz = tp.z - wz;
      if (dx * dx + dz * dz < MIN_TORCH_DIST_SQ) return false;
    }
    return true;
  };

  const hasAnyFeatureNear = (wx, wz, radius = MIN_FEATURE_DIST) => {
    const r2 = radius * radius;
    for (const p of placed) {
      const dx = p.x - wx;
      const dz = p.z - wz;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  };

  const hasNearbyType = (wx, wz, type, radius = CELL * 5.5) => {
    const r2 = radius * radius;
    for (const p of placed) {
      if (p.type !== type) continue;
      const dx = p.x - wx;
      const dz = p.z - wz;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  };

  const pickWeighted = (pool, wx, wz) => {
    const fresh = pool.filter(([type]) => !hasNearbyType(wx, wz, type));
    const candidates = fresh.length > 0 ? fresh : pool;
    let total = 0;
    for (const [, w] of candidates) total += w;
    let roll = rng() * total;
    for (const [type, w] of candidates) {
      roll -= w;
      if (roll <= 0) return type;
    }
    return candidates[candidates.length - 1][0];
  };

  const placeItem = (type, r, c, face, { allowStack = false, overrides = {} } = {}) => {
    const key = `${r},${c}:${face}`;
    if (!allowStack && placedFaces.has(key)) return false;
    const fCfg = FACE_CONFIG[face];
    const wx = c * CELL + fCfg.dx;
    const wz = r * CELL + fCfg.dz;

    if (type === 'torch') {
      if (!canPlaceTorch(wx, wz)) return false;
      // Use lightweight additive flame glow (no PointLight) so scattered torches
      // add zero extra dynamic lights to the forward PBR fragment shader.
      addWallTorch(parentGroup, loader, r, c, face, {
        seed: rng() * 100,
        withLight: false,
      });
      torchPositions.push({ x: wx, z: wz });
    } else {
      const resolvedType = type === 'pilaster' && pilasterRng() < 0.5 ? 'pilasterDamaged' : type;
      addWallDressing(parentGroup, loader, resolvedType, r, c, face, overrides);
    }

    placedFaces.add(key);
    placed.push({ x: wx, z: wz, type });
    return true;
  };

  // Paired single-face vignette: grate (or thin grate) mounted slightly higher with rubble beneath
  const placeGrateWithRubble = (r, c, face) => {
    const useThin = rng() < 0.5;
    placeItem(useThin ? 'grateThin' : 'grate', r, c, face, {
      overrides: { mountY: useThin ? 0.96 : 0.90 },
    });
    placeItem('rubble', r, c, face, { allowStack: true });
  };

  // Paired single-face vignette: creeping roots growing from floor behind a rubble pile
  const placeRootsWithRubble = (r, c, face) => {
    placeItem('roots', r, c, face);
    placeItem('rubble', r, c, face, { allowStack: true });
  };

  const allowRoots = level !== 0;

  const STANDALONE_DEAD_END_POOL = [
    ['banner', 2.4],
    ['grate', 1.8],
    ['grateThin', 1.8],
    ['chains', 2.0],
    ...(allowRoots ? [['roots', 1.6]] : []),
    ['rubble', 1.2],
  ];

  const STANDALONE_POOL = [
    ['pilaster', 1.6],
    ['chains', 1.8],
    ['grate', 1.4],
    ['grateThin', 1.5],
    ...(allowRoots ? [['roots', 1.5]] : []),
    ['rubble', 1.3],
    ['banner', 1.4],
  ];

  // Collect all candidate wall faces first, grouped by priority
  const deadEndCandidates = [];
  const generalCandidates = [];
  const clearFaceSet = new Set();

  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (!_isWalkableFloor(r, c)) continue;

      const openN = _isWalkableFloor(r - 1, c);
      const openS = _isWalkableFloor(r + 1, c);
      const openW = _isWalkableFloor(r, c - 1);
      const openE = _isWalkableFloor(r, c + 1);
      const openCount = (openN ? 1 : 0) + (openS ? 1 : 0) + (openW ? 1 : 0) + (openE ? 1 : 0);

      // 1. Dead end (exactly 1 open exit) → prioritize the opposite focal wall
      if (openCount === 1) {
        const endFace = openN ? 'south' : openS ? 'north' : openW ? 'east' : 'west';
        if (_isSolidWall(r + FACE_CONFIG[endFace].dr, c + FACE_CONFIG[endFace].dc) && isFaceClear(r, c, endFace)) {
          deadEndCandidates.push({ r, c, face: endFace });
        }
      }

      const openness = _roomOpenness(r, c);
      const isLargeRoom = openness >= 6;
      const isStraightNS = openN && openS && !openW && !openE;
      const isStraightEW = openW && openE && !openN && !openS;
      const corridorLen = isStraightNS
        ? _measureCorridorRun(r, c, 'ns')
        : isStraightEW
          ? _measureCorridorRun(r, c, 'ew')
          : 0;

      for (const face of FACES) {
        const fCfg = FACE_CONFIG[face];
        if (!_isSolidWall(r + fCfg.dr, c + fCfg.dc)) continue;
        if (!isFaceClear(r, c, face)) continue;

        clearFaceSet.add(`${r},${c}:${face}`);
        const { span, indexFromStart } = _measureWallSpan(r, c, face);
        generalCandidates.push({
          r,
          c,
          face,
          span,
          indexFromStart,
          isLargeRoom,
          corridorLen,
          openCount,
        });
      }
    }
  }

  // Shuffle general candidates deterministically so sparse spacing doesn't bias
  // strictly toward top-left corners of rooms/corridors.
  for (let i = generalCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = generalCandidates[i];
    generalCandidates[i] = generalCandidates[j];
    generalCandidates[j] = tmp;
  }

  // ── PASS 1: Dead ends (~85% get a focal piece or paired vignette) ─────────
  for (const cand of deadEndCandidates) {
    if (rng() > 0.85) continue;
    const fCfg = FACE_CONFIG[cand.face];
    const wx = cand.c * CELL + fCfg.dx;
    const wz = cand.r * CELL + fCfg.dz;
    const roll = rng();
    if (roll < 0.25) {
      placeGrateWithRubble(cand.r, cand.c, cand.face);
    } else if (allowRoots && roll < 0.42) {
      placeRootsWithRubble(cand.r, cand.c, cand.face);
    } else if (roll < 0.60 && canPlaceTorch(wx, wz)) {
      placeItem('torch', cand.r, cand.c, cand.face);
    } else {
      const type = pickWeighted(STANDALONE_DEAD_END_POOL, wx, wz);
      placeItem(type, cand.r, cand.c, cand.face);
    }
  }

  // ── PASS 2: Curated multi-prop vignettes on long corridors & large rooms ──
  // (a) Framed Standard: 2 Stone Pilasters flanking a Red Banner in between
  for (const cand of generalCandidates) {
    if (cand.span < 3 || (!cand.isLargeRoom && cand.corridorLen < 3)) continue;
    const isHoriz = cand.face === 'north' || cand.face === 'south';
    const stepR = isHoriz ? 0 : 1;
    const stepC = isHoriz ? 1 : 0;

    const rPrev = cand.r - stepR, cPrev = cand.c - stepC;
    const rNext = cand.r + stepR, cNext = cand.c + stepC;
    const kPrev = `${rPrev},${cPrev}:${cand.face}`;
    const kMid  = `${cand.r},${cand.c}:${cand.face}`;
    const kNext = `${rNext},${cNext}:${cand.face}`;

    if (!clearFaceSet.has(kPrev) || !clearFaceSet.has(kNext)) continue;
    if (placedFaces.has(kPrev) || placedFaces.has(kMid) || placedFaces.has(kNext)) continue;

    const fCfg = FACE_CONFIG[cand.face];
    const wx = cand.c * CELL + fCfg.dx;
    const wz = cand.r * CELL + fCfg.dz;
    // Keep generous breathing room around framed-banner bays
    if (hasAnyFeatureNear(wx, wz, CELL * 4.5)) continue;
    if (hasNearbyType(wx, wz, 'banner', CELL * 7.0)) continue;
    if (rng() > 0.35) continue;

    placeItem('pilaster', rPrev, cPrev, cand.face);
    placeItem('banner',   cand.r, cand.c, cand.face);
    placeItem('pilaster', rNext, cNext, cand.face);
  }

  // ── PASS 3: Sparse standalone props & paired single-face vignettes ────────
  for (const cand of generalCandidates) {
    const key = `${cand.r},${cand.c}:${cand.face}`;
    if (placedFaces.has(key)) continue;

    const fCfg = FACE_CONFIG[cand.face];
    const wx = cand.c * CELL + fCfg.dx;
    const wz = cand.r * CELL + fCfg.dz;

    // Enforce generous spacing so stone walls breathe and props feel intentional
    if (hasAnyFeatureNear(wx, wz, MIN_FEATURE_DIST)) continue;

    let chance = 0.16;
    if (cand.corridorLen >= 3 || cand.isLargeRoom) chance = 0.32;
    else if (cand.span >= 3) chance = 0.24;

    if (rng() >= chance) continue;

    const styleRoll = rng();
    if (styleRoll < 0.18) {
      // Paired grate + rubble below it
      placeGrateWithRubble(cand.r, cand.c, cand.face);
    } else if (allowRoots && styleRoll < 0.30) {
      // Paired creeping roots + rubble at the base
      placeRootsWithRubble(cand.r, cand.c, cand.face);
    } else if (styleRoll < 0.44 && canPlaceTorch(wx, wz)) {
      // Occasional flickering wall torch
      placeItem('torch', cand.r, cand.c, cand.face);
    } else {
      const type = pickWeighted(STANDALONE_POOL, wx, wz);
      placeItem(type, cand.r, cand.c, cand.face);
    }
  }
}
