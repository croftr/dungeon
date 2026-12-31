import { describe, it, expect, beforeEach } from 'vitest';
import * as THREE from 'three';
import { changeMapArray, CELL_FLOOR, CELL_WALL } from '../src/map.js';
import { player, getForwardCorridorDistance, isInFrontOfPlayer } from '../src/player.js';
import {
  initQuarks,
  updateQuarks,
  triggerFrostboltEffect,
  triggerBanishmentEffect,
  triggerLightningboltEffect,
  triggerFireballEffect,
  triggerWaterboltEffect,
  triggerHolyboltEffect,
  triggerDarkboltEffect,
} from '../src/quarks-intro.js';

describe('magical bolt corridor distance and 3D VFX lifecycle', () => {
  beforeEach(() => {
    // 1×12 horizontal corridor surrounded by walls:
    // row 1, col 1..10 are floor; col 0 and col 11 are walls.
    const W = CELL_WALL;
    const F = CELL_FLOOR;
    const grid = [
      [W, W, W, W, W, W, W, W, W, W, W, W],
      [W, F, F, F, F, F, F, F, F, F, F, W],
      [W, W, W, W, W, W, W, W, W, W, W, W],
    ];
    changeMapArray(grid);
    player.gridRow = 1;
    player.gridCol = 1;
    player.facing = 1; // East (+col)
  });

  it('measures distance to the near face of the wall down a corridor', () => {
    // 9 open cells ahead (cols 2..10), wall at col 11 (step 10) → wall face at 9.5 cells
    expect(getForwardCorridorDistance(20)).toBe(9.5);

    // Facing West directly into the wall at col 0 (step 1) → wall face at 0.5 cells
    player.facing = 3;
    expect(getForwardCorridorDistance(20)).toBe(0.5);

    // Capped by maxSteps when corridor is longer than maxSteps
    player.facing = 1;
    expect(getForwardCorridorDistance(4)).toBe(4);
  });

  it('detects monsters down a long corridor beyond the old 4-cell limit, stopping at walls', () => {
    // Monster at col 9 (8 cells east) is visible along corridor with range 20
    expect(isInFrontOfPlayer(1, 9, 20)).toBe(true);
    // Out-of-bounds / behind wall at col 12 is blocked
    expect(isInFrontOfPlayer(1, 12, 20)).toBe(false);
  });

  it('spawns 3D bolt meshes + corridor PointLight and cleans them up after impact', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(2, 1, 2);
    camera.lookAt(12, 1, 2);
    camera.updateMatrixWorld();

    initQuarks(scene, camera);
    const baselineChildren = scene.children.length;

    triggerFrostboltEffect(5, { hitType: 'wall' });
    triggerBanishmentEffect(4, { hitType: 'monster' });
    triggerLightningboltEffect(3, { hitType: 'monster' });
    triggerFireballEffect(2, { hitType: 'wall' });
    triggerWaterboltEffect(2, { hitType: 'wall' });
    triggerHolyboltEffect(2, { hitType: 'wall' });
    triggerDarkboltEffect(2, { hitType: 'wall' });

    // Each bolt adds a 3D Group + a corridor-illuminating PointLight
    const lights = scene.children.filter((c) => c.isPointLight);
    expect(lights.length).toBe(7);

    // Advance simulation long enough for all bolts to travel, impact, and fade out
    for (let i = 0; i < 60; i++) {
      updateQuarks(0.04);
    }

    // All bolt groups, impact rings, and PointLights should be removed from scene
    const remainingLights = scene.children.filter((c) => c.isPointLight);
    expect(remainingLights.length).toBe(0);
    // Only batchRenderer (baseline) + any still-expiring particle emitters remain
    expect(scene.children.length).toBeGreaterThanOrEqual(baselineChildren);
  });
});
