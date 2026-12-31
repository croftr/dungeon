// ─────────────────────────────────────────────────────────────────────────────
//  MINIMAP MARKERS  (ephemeral per-level registry — rebuilt on every level load)
//
//  Holds lightweight points-of-interest spawned on the current level (chests,
//  portcullises, doors, portals, merchants/NPCs, crafting stations, racks,
//  cabinets). No save-game state lives here: markers are populated fresh by
//  objects.js / portal spawners, and minimap.js only draws markers whose grid
//  cell has been revealed in explored.js.
// ─────────────────────────────────────────────────────────────────────────────

const _markers = [];

/** Clear all markers for the outgoing level (called by clearObjects). */
export function clearMinimapMarkers() {
  _markers.length = 0;
}

/**
 * Register a point-of-interest marker on the current level.
 *
 * @param {object} marker
 * @param {'chest'|'treasure-pile'|'rack'|'cabinet'|'portcullis'|'boss-portcullis'|'door'|'portal'|'crystal'|'merchant'|'npc'|'anvil'|'alchemy'|'base-camp'} marker.type
 * @param {number} marker.row
 * @param {number} marker.col
 * @param {() => boolean} [marker.isEmpty]  Live predicate for lootable containers
 */
export function registerMinimapMarker(marker) {
  if (!marker || typeof marker.row !== 'number' || typeof marker.col !== 'number') return;
  const idx = _markers.findIndex(m => m.type === marker.type && m.row === marker.row && m.col === marker.col);
  if (idx >= 0) _markers[idx] = marker;
  else _markers.push(marker);
}

/** Return the live list of markers on the current level. */
export function getMinimapMarkers() {
  return _markers;
}
