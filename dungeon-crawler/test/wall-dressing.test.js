import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import {
  changeMapArray,
  level0Map,
  level1Map,
  level2Map,
  level3Map,
  level4Map,
  level5Map,
} from '../src/map.js';
import { WALL_DRESSING_DEFS, populateLevelWallDressing } from '../src/wall-dressing.js';

const LEVEL_MAPS = [level0Map, level1Map, level2Map, level3Map, level4Map, level5Map];

describe('wall-dressing pilasters', () => {
  it('defines intact and damaged pilaster GLBs that exist in public/', () => {
    expect(WALL_DRESSING_DEFS.pilaster?.model).toBe('/items/props/wall-dressing/stone-pilaster.glb');
    expect(WALL_DRESSING_DEFS.pilasterDamaged?.model).toBe('/items/props/wall-dressing/stone-pilaster-damaged.glb');

    for (const key of ['pilaster', 'pilasterDamaged']) {
      const rel = WALL_DRESSING_DEFS[key].model.replace(/^\//, '');
      const fullPath = resolve(process.cwd(), 'public', rel);
      expect(existsSync(fullPath), `missing ${fullPath}`).toBe(true);
    }
  });

  it('replaces roughly half of placed pilasters with pilasterDamaged across levels 0-5', () => {
    const dummyLoader = { load: () => {} };
    let totalIntact = 0;
    let totalDamaged = 0;

    for (let lvl = 0; lvl <= 5; lvl++) {
      changeMapArray(LEVEL_MAPS[lvl]);
      const group = new THREE.Group();
      populateLevelWallDressing(group, dummyLoader, lvl);

      let intact = 0;
      let damaged = 0;
      for (const child of group.children) {
        if (child.name.startsWith('wall-dressing:pilaster:')) intact++;
        else if (child.name.startsWith('wall-dressing:pilasterDamaged:')) damaged++;
      }
      totalIntact += intact;
      totalDamaged += damaged;
    }

    const total = totalIntact + totalDamaged;
    expect(total).toBeGreaterThan(0);
    const damagedRatio = totalDamaged / total;
    console.log(`Pilasters across levels 0-5: intact=${totalIntact}, damaged=${totalDamaged} (${(damagedRatio * 100).toFixed(1)}%)`);
    expect(damagedRatio).toBeGreaterThanOrEqual(0.35);
    expect(damagedRatio).toBeLessThanOrEqual(0.65);
  });
});
