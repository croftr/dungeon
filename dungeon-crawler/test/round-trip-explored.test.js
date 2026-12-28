/**
 * test/round-trip-explored.test.js
 *
 * Unit and save round-trip tests for src/explored.js (fog-of-war discovery).
 */

import { describe, it, expect } from 'vitest';
import { freshImport } from './helpers/fresh-modules.js';

function jsonRoundTrip(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// Small test map: two 3x3 rooms separated by a solid wall column (col 4),
// with a closed portcullis at (2, 4).
function makeTestMap() {
  return [
    [1, 1, 1, 1, 1, 1, 1, 1, 1], // 0
    [1, 0, 0, 0, 1, 0, 0, 0, 1], // 1
    [1, 0, 0, 0, 4, 0, 0, 0, 1], // 2
    [1, 0, 0, 0, 1, 0, 0, 0, 1], // 3
    [1, 1, 1, 1, 1, 1, 1, 1, 1], // 4
  ];
}

describe('explored.js — fog-of-war discovery', () => {
  it('reveals visible floor cells around the player and hides cells behind walls/portcullises', async () => {
    const mod = await freshImport('src/explored.js');
    const grid = makeTestMap();

    const changed = mod.revealAround(1, 2, 2, grid, 3.6);
    expect(changed).toBe(true);

    // West room is visible
    expect(mod.isCellExplored(1, 2, 2)).toBe(true);
    expect(mod.isCellExplored(1, 1, 1)).toBe(true);
    expect(mod.isCellExplored(1, 3, 3)).toBe(true);

    // Closed portcullis directly in view is visible, but east room behind it is NOT
    expect(mod.isCellExplored(1, 2, 4)).toBe(true);
    expect(mod.isCellExplored(1, 2, 5)).toBe(false);
    expect(mod.isCellExplored(1, 1, 5)).toBe(false);
    expect(mod.isCellExplored(1, 3, 5)).toBe(false);

    // Solid walls are not stored in the explored set
    expect(mod.isCellExplored(1, 0, 2)).toBe(false);
    expect(mod.isCellExplored(1, 1, 4)).toBe(false);

    // Opening the portcullis lets subsequent revealAround see into the east room
    grid[2][4] = 0;
    mod.revealAround(1, 2, 3, grid, 3.6);
    expect(mod.isCellExplored(1, 2, 5)).toBe(true);
  });

  it('does not peek diagonally through two touching wall corners', async () => {
    const mod = await freshImport('src/explored.js');
    const grid = [
      [1, 1, 1, 1],
      [1, 0, 1, 1],
      [1, 1, 0, 1],
      [1, 1, 1, 1],
    ];

    mod.revealAround(0, 1, 1, grid, 3.6);
    expect(mod.isCellExplored(0, 1, 1)).toBe(true);
    expect(mod.isCellExplored(0, 2, 2)).toBe(false);
  });
});

describe('round-trip: explored.js', () => {
  it('empty state survives round-trip', async () => {
    const mod1 = await freshImport('src/explored.js');
    const saved = jsonRoundTrip(mod1.captureExploredState());
    expect(saved).toEqual({});

    const mod2 = await freshImport('src/explored.js');
    mod2.restoreExploredState(saved);
    expect(mod2.captureExploredState()).toEqual({});
  });

  it('multi-level explored cells survive JSON round-trip', async () => {
    const mod1 = await freshImport('src/explored.js');
    const grid = makeTestMap();
    mod1.revealAround(0, 2, 2, grid, 2.5);
    mod1.revealAround(2, 2, 6, grid, 2.5);

    const saved = jsonRoundTrip(mod1.captureExploredState());
    expect(Object.keys(saved).sort()).toEqual(['0', '2']);
    expect(saved['0']).toContain('2,2');
    expect(saved['2']).toContain('2,6');

    const mod2 = await freshImport('src/explored.js');
    mod2.restoreExploredState(saved);
    expect(mod2.isCellExplored(0, 2, 2)).toBe(true);
    expect(mod2.isCellExplored(2, 2, 6)).toBe(true);
    expect(mod2.isCellExplored(1, 2, 2)).toBe(false);
    expect(mod2.captureExploredState()).toEqual(saved);
  });

  it('restoreExploredState(null) clears state without throwing', async () => {
    const mod = await freshImport('src/explored.js');
    mod.revealAround(0, 2, 2, makeTestMap(), 2.5);
    expect(mod.isCellExplored(0, 2, 2)).toBe(true);

    expect(() => mod.restoreExploredState(null)).not.toThrow();
    expect(mod.isCellExplored(0, 2, 2)).toBe(false);
    expect(mod.captureExploredState()).toEqual({});
  });
});
