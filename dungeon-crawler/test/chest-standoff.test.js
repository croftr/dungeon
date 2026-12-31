import { describe, it, expect } from 'vitest';
import { changeMapArray, CELL, cellToWorld } from '../src/map.js';
import { addChest, addWeaponRack, addSpellCabinet, getChestCameraOffset, isWithinChestReach, clearObjects } from '../src/objects.js';
import { initPlayer, setCallbacks, playerWorldPos, moveForward, turnPlayer, player, tweenGroup } from '../src/player.js';

// Small synthetic map:
//   row 0: all walls
//   row 1: wall | floor | floor | floor | wall   (col 1..3 open; row 0 is north wall)
//   row 2: wall | floor | floor | floor | wall
//   row 3: wall | floor | floor | floor | wall   (row 4 is south wall)
//   row 4: all walls
//   row 5: wall | floor | floor | floor | wall   (1-tile-wide corridor between row 4 & row 6 walls)
//   row 6: all walls
const TEST_MAP = [
  [1, 1, 1, 1, 1],
  [1, 0, 0, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 1, 1, 1, 1],
  [1, 0, 0, 0, 1],
  [1, 1, 1, 1, 1],
];

const noopLoader = { load: () => {} };
const noopScene = { remove: () => {}, add: () => {} };

function makeCamera() {
  return {
    position: {
      x: 0,
      y: 0,
      z: 0,
      set(x, y, z) { this.x = x; this.y = y; this.z = z; },
    },
    rotation: { order: 'YXZ', x: 0, y: 0, z: 0 },
  };
}

describe('wall-chest half-square camera standoff', () => {
  it('registers half-cell standoff for interactive chests against N/S/E/W walls', () => {
    changeMapArray(TEST_MAP);
    clearObjects(noopScene);

    // North wall chest at (row=1, col=2), facing South (rotY=0)
    addChest(noopScene, noopLoader, 2, 1, 0, -0.7, ['Gold Coins']);
    expect(getChestCameraOffset(1, 2)).toEqual({ dx: 0, dz: CELL * 0.5 });

    // South wall chest at (row=3, col=2), facing North (rotY=Math.PI)
    addChest(noopScene, noopLoader, 2, 3, Math.PI, 0.7, ['Gold Coins']);
    expect(getChestCameraOffset(3, 2)).toEqual({ dx: 0, dz: -CELL * 0.5 });

    // West wall chest at (row=2, col=1), facing East (rotY=Math.PI/2)
    addChest(noopScene, noopLoader, 1, 2, Math.PI / 2, 0, ['Gold Coins']);
    expect(getChestCameraOffset(2, 1)).toEqual({ dx: CELL * 0.5, dz: 0 });

    // East wall chest at (row=2, col=3), facing West (rotY=-Math.PI/2)
    addChest(noopScene, noopLoader, 3, 2, -Math.PI / 2, 0, ['Gold Coins']);
    expect(getChestCameraOffset(2, 3)).toEqual({ dx: -CELL * 0.5, dz: 0 });

    // Non-interactive chest should NOT register an offset
    addChest(noopScene, noopLoader, 1, 1, 0, -0.7, [], undefined, false);
    expect(getChestCameraOffset(1, 1)).toBeNull();

    // Chest in a 1-tile-wide corridor (row 5 has walls at row 4 AND row 6)
    // must NOT register an offset so the camera never shifts into the opposite wall
    addChest(noopScene, noopLoader, 2, 5, 0, -0.7, ['Gold Coins']);
    expect(getChestCameraOffset(5, 2)).toBeNull();

    // clearObjects removes all registered offsets
    clearObjects(noopScene);
    expect(getChestCameraOffset(1, 2)).toBeNull();
  });

  it('moves the camera half a grid square forward when stepping onto a wall-chest cell', () => {
    changeMapArray(TEST_MAP);
    clearObjects(noopScene);
    addChest(noopScene, noopLoader, 2, 1, 0, -0.7, ['Gold Coins']);

    setCallbacks({
      moved: () => {},
      reached: () => {},
      blocked: () => false,
      cellCameraOffset: getChestCameraOffset,
    });

    const camera = makeCamera();
    // Start at (row=2, col=2) facing North (0), one square in front of the chest at (1, 2)
    initPlayer(2, 2, camera, 0);
    const startWorld = cellToWorld(2, 2);
    expect(camera.position.z).toBe(startWorld.z); // 4.0

    // Expected resting position on chest cell (1, 2): z = 1 * CELL + 0.5 * CELL = 3.0
    // (half a grid square forward from z = 4.0 instead of full square to z = 2.0)
    const chestRest = playerWorldPos(1, 2);
    expect(chestRest.z).toBe(startWorld.z - CELL * 0.5);

    moveForward(camera, 1);
    expect(player.gridRow).toBe(1);
    expect(player.gridCol).toBe(2);

    // Advance tween past completion
    tweenGroup.update(performance.now() + 1000);
    expect(player.moving).toBe(false);
    expect(camera.position.x).toBe(chestRest.x);
    expect(camera.position.z).toBe(chestRest.z);

    // Stepping backward returns to (2, 2) at z = 4.0
    moveForward(camera, -1);
    tweenGroup.update(performance.now() + 2000);
    expect(player.gridRow).toBe(2);
    expect(camera.position.z).toBe(startWorld.z);

    clearObjects(noopScene);
  });

  it('registers half-cell standoff for weapon racks and spell cabinets using wall offset direction', () => {
    changeMapArray(TEST_MAP);
    clearObjects(noopScene);

    // Weapon rack against East wall with rotY=+PI/2 and offsetX=+0.65 (symmetric rack orientation)
    addWeaponRack(noopScene, noopLoader, 3, 2, Math.PI / 2, 0.65, 0, ['Iron Sword']);
    expect(getChestCameraOffset(2, 3)).toEqual({ dx: -CELL * 0.5, dz: 0 });

    // Weapon rack against West wall with rotY=-PI/2 and offsetX=-0.75
    addWeaponRack(noopScene, noopLoader, 1, 2, -Math.PI / 2, -0.75, 0, ['Iron Sword']);
    expect(getChestCameraOffset(2, 1)).toEqual({ dx: CELL * 0.5, dz: 0 });

    // Spell cabinet against North wall with dominant offsetZ=-1.0 and side offsetX=0.45
    addSpellCabinet(noopScene, noopLoader, 2, 1, 0, 0.45, -1.0, ['Scroll of Fireball']);
    expect(getChestCameraOffset(1, 2)).toEqual({ dx: 0, dz: CELL * 0.5 });

    // Spell cabinet against South wall
    addSpellCabinet(noopScene, noopLoader, 2, 3, Math.PI, 0, 0.7, ['Scroll of Heal']);
    expect(getChestCameraOffset(3, 2)).toEqual({ dx: 0, dz: -CELL * 0.5 });

    // Weapon rack in 1-tile-wide corridor (walls N and S) must not offset into opposite wall
    addWeaponRack(noopScene, noopLoader, 2, 5, 0, 0, -0.7, ['Iron Sword']);
    expect(getChestCameraOffset(5, 2)).toBeNull();

    clearObjects(noopScene);
  });

  it('does not shift the camera when walking past a wall chest side-on or with back to it', () => {
    changeMapArray(TEST_MAP);
    clearObjects(noopScene);
    // North wall chest at (row=1, col=2), facing South
    addChest(noopScene, noopLoader, 2, 1, 0, -0.7, ['Gold Coins']);

    setCallbacks({
      moved: () => {},
      reached: () => {},
      blocked: () => false,
      cellCameraOffset: getChestCameraOffset,
    });

    const camera = makeCamera();
    const chestCellCenter = cellToWorld(1, 2);

    // Side-on: start at (1, 1) facing East (1) and walk straight past (1, 2) to (1, 3)
    initPlayer(1, 1, camera, 1);
    expect(camera.position.z).toBe(chestCellCenter.z);

    moveForward(camera, 1);
    tweenGroup.update(performance.now() + 1000);
    expect(player.gridRow).toBe(1);
    expect(player.gridCol).toBe(2);
    expect(camera.position.x).toBe(chestCellCenter.x);
    expect(camera.position.z).toBe(chestCellCenter.z);

    moveForward(camera, 1);
    tweenGroup.update(performance.now() + 2000);
    expect(player.gridRow).toBe(1);
    expect(player.gridCol).toBe(3);
    expect(camera.position.z).toBe(chestCellCenter.z);

    // Back to chest: start at (2, 2) facing South (2) and step backward onto (1, 2)
    initPlayer(2, 2, camera, 2);
    moveForward(camera, -1);
    tweenGroup.update(performance.now() + 3000);
    expect(player.gridRow).toBe(1);
    expect(player.gridCol).toBe(2);
    expect(camera.position.z).toBe(chestCellCenter.z);

    clearObjects(noopScene);
  });

  it('eases to/from the half-square standoff when turning to face or look away from a wall chest', () => {
    changeMapArray(TEST_MAP);
    clearObjects(noopScene);
    // North wall chest at (row=1, col=2), facing South
    addChest(noopScene, noopLoader, 2, 1, 0, -0.7, ['Gold Coins']);

    setCallbacks({
      moved: () => {},
      reached: () => {},
      blocked: () => false,
      cellCameraOffset: getChestCameraOffset,
    });

    const camera = makeCamera();
    const chestCellCenter = cellToWorld(1, 2);

    // Standing on (1, 2) facing East (side-on) -> centered on tile
    initPlayer(1, 2, camera, 1);
    expect(camera.position.z).toBe(chestCellCenter.z);

    // Turn left to face North (facing the chest) -> eases to half-square standoff
    turnPlayer(camera, -1);
    tweenGroup.update(performance.now() + 1000);
    expect(player.facing).toBe(0);
    expect(camera.position.z).toBe(chestCellCenter.z + CELL * 0.5);

    // Turn right back to East (side-on) -> eases back to tile center
    turnPlayer(camera, 1);
    tweenGroup.update(performance.now() + 2000);
    expect(player.facing).toBe(1);
    expect(camera.position.z).toBe(chestCellCenter.z);

    clearObjects(noopScene);
  });
});

describe('chest interaction reach', () => {
  it('requires standing on the same grid square as the chest', () => {
    // Same square
    expect(isWithinChestReach(1, 2, 1, 2)).toBe(true);

    // One square away orthogonally (N/S/E/W)
    expect(isWithinChestReach(2, 2, 1, 2)).toBe(false);
    expect(isWithinChestReach(0, 2, 1, 2)).toBe(false);
    expect(isWithinChestReach(1, 1, 1, 2)).toBe(false);
    expect(isWithinChestReach(1, 3, 1, 2)).toBe(false);

    // One square away diagonally
    expect(isWithinChestReach(2, 3, 1, 2)).toBe(false);
    expect(isWithinChestReach(2, 1, 1, 2)).toBe(false);
  });

  it('rounds fractional chest coordinates such as the Level 0 starter stash', () => {
    // Starter Stash is placed at (row=10, col=13.4) against the east wall
    expect(isWithinChestReach(10, 13, 10, 13.4)).toBe(true);
    expect(isWithinChestReach(10, 12, 10, 13.4)).toBe(false);
    expect(isWithinChestReach(11, 13, 10, 13.4)).toBe(false);
  });
});
