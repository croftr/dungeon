// ─────────────────────────────────────────────────────────────────────────────
//  EXPLORED / FOG-OF-WAR STATE  (pure data module — no DOM / Canvas / Three.js)
//
//  Tracks which map cells the party has seen on each level so the minimap
//  progressively discloses areas as the party explores, like classic dungeon
//  crawlers and Diablo-style maps.
//
//  Persisted via captureExploredState() / restoreExploredState() in save.js.
// ─────────────────────────────────────────────────────────────────────────────

// Cell types that block line-of-sight and are not stored as walkable floor
// (mirrors map.js constants without importing Three.js).
const CELL_WALL = 1;
const CELL_PORTCULLIS = 4;
const CELL_BLACK_WALL = 7;

export const DEFAULT_REVEAL_RADIUS = 3.6;

/** Per-level explored cell sets: levelKey (string) -> Set<"row,col"> */
const _exploredByLevel = new Map();

function _levelKey(levelNum) {
  return String(levelNum ?? 0);
}

function _isSolidWall(cell) {
  return cell === CELL_WALL || cell === CELL_BLACK_WALL;
}

function _isOpaque(cell) {
  return cell === CELL_WALL || cell === CELL_BLACK_WALL || cell === CELL_PORTCULLIS;
}

/**
 * Grid line-of-sight check from (r0, c0) to (r1, c1).
 * Intermediate opaque cells block vision, and diagonal steps cannot squeeze
 * between two orthogonally adjacent opaque cells. The target cell (r1, c1)
 * itself is allowed to be opaque (e.g. a closed portcullis directly in view).
 */
export function hasLineOfSight(mapGrid, r0, c0, r1, c1) {
  if (r0 === r1 && c0 === c1) return true;
  const rows = mapGrid.length;
  const cols = mapGrid[0]?.length ?? 0;

  const dr = r1 - r0;
  const dc = c1 - c0;
  const steps = Math.max(Math.abs(dr), Math.abs(dc)) * 6;

  let prevR = r0;
  let prevC = c0;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const curR = Math.floor(r0 + 0.5 + dr * t);
    const curC = Math.floor(c0 + 0.5 + dc * t);

    if (curR === prevR && curC === prevC) continue;

    // Prevent peeking diagonally through a sealed corner (two walls touching diagonally)
    if (curR !== prevR && curC !== prevC) {
      const a = (prevR >= 0 && prevR < rows && curC >= 0 && curC < cols)
        ? mapGrid[prevR][curC] : CELL_WALL;
      const b = (curR >= 0 && curR < rows && prevC >= 0 && prevC < cols)
        ? mapGrid[curR][prevC] : CELL_WALL;
      if (_isOpaque(a) && _isOpaque(b)) return false;
    }

    if (curR === r1 && curC === c1) return true;

    if (curR < 0 || curR >= rows || curC < 0 || curC >= cols) return false;
    if (_isOpaque(mapGrid[curR][curC])) return false;

    prevR = curR;
    prevC = curC;
  }

  return true;
}

/**
 * Mark all visible non-wall cells within `radius` of (centerRow, centerCol)
 * as explored on `levelNum`. Returns true if any new cell was revealed.
 */
export function revealAround(levelNum, centerRow, centerCol, mapGrid, radius = DEFAULT_REVEAL_RADIUS) {
  if (!mapGrid || mapGrid.length === 0) return false;
  const rows = mapGrid.length;
  const cols = mapGrid[0]?.length ?? 0;
  if (centerRow < 0 || centerRow >= rows || centerCol < 0 || centerCol >= cols) return false;

  const key = _levelKey(levelNum);
  let set = _exploredByLevel.get(key);
  if (!set) {
    set = new Set();
    _exploredByLevel.set(key, set);
  }

  const rBound = Math.ceil(radius);
  const r2 = radius * radius;
  const minR = Math.max(0, centerRow - rBound);
  const maxR = Math.min(rows - 1, centerRow + rBound);
  const minC = Math.max(0, centerCol - rBound);
  const maxC = Math.min(cols - 1, centerCol + rBound);

  let changed = false;

  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const dr = r - centerRow;
      const dc = c - centerCol;
      if (dr * dr + dc * dc > r2) continue;

      const cell = mapGrid[r][c];
      if (_isSolidWall(cell)) continue;

      const cellKey = `${r},${c}`;
      if (set.has(cellKey)) continue;

      if (hasLineOfSight(mapGrid, centerRow, centerCol, r, c)) {
        set.add(cellKey);
        changed = true;
      }
    }
  }

  return changed;
}

/** Returns true if (row, col) has been explored on `levelNum`. */
export function isCellExplored(levelNum, row, col) {
  const set = _exploredByLevel.get(_levelKey(levelNum));
  return set ? set.has(`${row},${col}`) : false;
}

/** Returns the Set of explored `"row,col"` keys for `levelNum` (or null). */
export function getExploredSet(levelNum) {
  return _exploredByLevel.get(_levelKey(levelNum)) ?? null;
}

/** Clear explored cells for a single level, or all levels if omitted. */
export function clearExplored(levelNum) {
  if (levelNum === undefined || levelNum === null) {
    _exploredByLevel.clear();
  } else {
    _exploredByLevel.delete(_levelKey(levelNum));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  SAVE / RESTORE
// ─────────────────────────────────────────────────────────────────────────────

/** Serialize explored cells per level into a plain JSON-able object. */
export function captureExploredState() {
  const out = {};
  for (const [levelKey, set] of _exploredByLevel.entries()) {
    if (set.size > 0) {
      out[levelKey] = [...set].sort();
    }
  }
  return out;
}

/** Restore explored cells from a saved plain object. Null-safe for old saves. */
export function restoreExploredState(data) {
  _exploredByLevel.clear();
  if (!data || typeof data !== 'object') return;
  for (const [levelKey, cells] of Object.entries(data)) {
    if (!Array.isArray(cells)) continue;
    const set = new Set();
    for (const k of cells) {
      if (typeof k === 'string') set.add(k);
    }
    if (set.size > 0) {
      _exploredByLevel.set(String(levelKey), set);
    }
  }
}
