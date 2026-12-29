// ─────────────────────────────────────────────────────────────────────────────
//  PLAYER MAP NOTES  (pure data module — no DOM / Canvas / Three.js)
//
//  Stores player-placed map markers and notes per dungeon level so players can
//  annotate locked doors, puzzles, secrets, or landmarks on the expanded map.
//  Persisted via captureMapNotes() / restoreMapNotes() in save.js.
// ─────────────────────────────────────────────────────────────────────────────

export const VALID_NOTE_ICONS = ['note', 'star', 'danger', 'key'];

/** Per-level notes: levelKey (string) -> Map<"row,col", { text: string, icon: string }> */
const _notesByLevel = new Map();

function _levelKey(levelNum) {
  return String(levelNum ?? 0);
}

function _cellKey(row, col) {
  return `${row},${col}`;
}

function _normalizeIcon(icon) {
  return VALID_NOTE_ICONS.includes(icon) ? icon : 'note';
}

/** Returns { text, icon } for (row, col) on `levelNum`, or null if none. */
export function getMapNote(levelNum, row, col) {
  const map = _notesByLevel.get(_levelKey(levelNum));
  if (!map) return null;
  const entry = map.get(_cellKey(row, col));
  return entry ? { ...entry } : null;
}

/** Returns an array of { row, col, text, icon } for all notes on `levelNum`. */
export function getMapNotesForLevel(levelNum) {
  const map = _notesByLevel.get(_levelKey(levelNum));
  if (!map || map.size === 0) return [];
  const out = [];
  for (const [key, val] of map.entries()) {
    const [rStr, cStr] = key.split(',');
    const row = Number(rStr);
    const col = Number(cStr);
    if (Number.isFinite(row) && Number.isFinite(col)) {
      out.push({ row, col, text: val.text, icon: val.icon });
    }
  }
  return out;
}

/**
 * Create or update a player note at (row, col) on `levelNum`.
 * Trims text to 140 chars. Calling with empty text removes the note unless
 * a non-default icon is explicitly chosen (allowing icon-only pins).
 */
export function setMapNote(levelNum, row, col, text, icon = 'note') {
  const cleanText = String(text ?? '').trim().slice(0, 140);
  const cleanIcon = _normalizeIcon(icon);
  if (!cleanText && cleanIcon === 'note') {
    deleteMapNote(levelNum, row, col);
    return;
  }
  const lKey = _levelKey(levelNum);
  let map = _notesByLevel.get(lKey);
  if (!map) {
    map = new Map();
    _notesByLevel.set(lKey, map);
  }
  map.set(_cellKey(row, col), { text: cleanText, icon: cleanIcon });
}

/** Remove the player note at (row, col) on `levelNum`, if any. */
export function deleteMapNote(levelNum, row, col) {
  const lKey = _levelKey(levelNum);
  const map = _notesByLevel.get(lKey);
  if (!map) return;
  map.delete(_cellKey(row, col));
  if (map.size === 0) _notesByLevel.delete(lKey);
}

/** Clear all notes on a single level, or all levels if omitted. */
export function clearMapNotes(levelNum) {
  if (levelNum === undefined || levelNum === null) {
    _notesByLevel.clear();
  } else {
    _notesByLevel.delete(_levelKey(levelNum));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  SAVE / RESTORE
// ─────────────────────────────────────────────────────────────────────────────

/** Serialize all player notes into a plain JSON-able object. */
export function captureMapNotes() {
  const out = {};
  for (const [levelKey, map] of _notesByLevel.entries()) {
    if (map.size === 0) continue;
    const levelObj = {};
    for (const key of [...map.keys()].sort()) {
      const val = map.get(key);
      levelObj[key] = { text: val.text, icon: val.icon };
    }
    out[levelKey] = levelObj;
  }
  return out;
}

/** Restore player notes from a saved plain object. Null-safe for older saves. */
export function restoreMapNotes(data) {
  _notesByLevel.clear();
  if (!data || typeof data !== 'object') return;
  for (const [levelKey, levelObj] of Object.entries(data)) {
    if (!levelObj || typeof levelObj !== 'object') continue;
    const map = new Map();
    for (const [cellKey, val] of Object.entries(levelObj)) {
      if (!val || typeof val !== 'object') continue;
      const text = String(val.text ?? '').trim().slice(0, 140);
      const icon = _normalizeIcon(val.icon);
      if (!text && icon === 'note') continue;
      map.set(cellKey, { text, icon });
    }
    if (map.size > 0) {
      _notesByLevel.set(String(levelKey), map);
    }
  }
}
