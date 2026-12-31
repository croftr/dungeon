import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { changeMapArray, CELL, cellToWorld } from '../src/map.js';
import { addPitLadder, getChestCameraOffset, clearObjects, interactables } from '../src/objects.js';
import { setCallbacks, playerWorldPos } from '../src/player.js';

// Mirrors the carved Level 1 pit-arrival basement room (3x3 floor surrounded by walls)
// Rows 0..4, cols 0..4 -> floor at rows 1..3, cols 1..3; ladder on north wall of (row 1, col 2).
const PIT_ROOM_MAP = [
  [1, 1, 1, 1, 1],
  [1, 0, 0, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 0, 0, 0, 1],
  [1, 1, 1, 1, 1],
];

describe('Level 1 pit ladder visibility and clickability', () => {
  it('registers half-cell camera standoff on the ladder tile so the camera stays framed in front of the ladder', () => {
    changeMapArray(PIT_ROOM_MAP);
    const scene = new THREE.Scene();
    clearObjects(scene);
    setCallbacks({ cellCameraOffset: getChestCameraOffset });

    addPitLadder(scene, { load: () => {} }, 2, 1, Math.PI / 2, 0, -0.8, 1.3);

    expect(getChestCameraOffset(1, 2)).toEqual({ dx: 0, dz: CELL * 0.5 });

    // Facing North (0) on the ladder cell stands half a square south of cell center
    const facingNorth = playerWorldPos(1, 2, 0);
    const cellCenter = cellToWorld(1, 2);
    expect(facingNorth.z).toBe(cellCenter.z + CELL * 0.5);

    // Facing South (2) away from the ladder stays centered on the tile
    const facingSouth = playerWorldPos(1, 2, 2);
    expect(facingSouth.z).toBe(cellCenter.z);
  });

  it('adds a solid invisible hitbox immediately so center-screen clicks hit from both (row+1) and the ladder tile', () => {
    changeMapArray(PIT_ROOM_MAP);
    const scene = new THREE.Scene();
    clearObjects(scene);
    setCallbacks({ cellCameraOffset: getChestCameraOffset });

    addPitLadder(scene, { load: () => {} }, 2, 1, Math.PI / 2, 0, -0.8, 1.3);
    scene.updateMatrixWorld(true);

    expect(interactables.length).toBe(1);
    const hitbox = interactables[0];
    expect(hitbox.userData.isPitLadder).toBe(true);
    expect(hitbox.userData.gridRow).toBe(1);
    expect(hitbox.userData.gridCol).toBe(2);
    expect(hitbox.visible).toBe(true);
    expect(hitbox.material.visible).toBe(false);

    // Raycast straight ahead (center of screen) from both the room center (2, 2)
    // and the ladder cell (1, 2) with camera standoff applied.
    for (const pos of [playerWorldPos(2, 2, 0), playerWorldPos(1, 2, 0)]) {
      const cam = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 100);
      cam.position.set(pos.x, pos.y, pos.z);
      cam.rotation.order = 'YXZ';
      cam.rotation.y = 0; // North (-Z)
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();

      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), cam);
      const hits = rc.intersectObjects(interactables, false);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0].object.userData.isPitLadder).toBe(true);
    }
  });

  it('disables frustum culling on loaded ladder meshes so the SkinnedMesh never vanishes up close', () => {
    changeMapArray(PIT_ROOM_MAP);
    const scene = new THREE.Scene();
    clearObjects(scene);

    const mockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.MeshBasicMaterial());
    expect(mockMesh.frustumCulled).toBe(true);
    const mockGroup = new THREE.Group();
    mockGroup.add(mockMesh);

    const syncLoader = {
      load: (_url, onLoad) => onLoad({ scene: mockGroup }),
    };
    addPitLadder(scene, syncLoader, 2, 1, Math.PI / 2, 0, -0.8, 1.3);

    expect(mockMesh.frustumCulled).toBe(false);
  });

  it('punches a ceiling hole group above the pit ladder at WALL_H', () => {
    changeMapArray(PIT_ROOM_MAP);
    const scene = new THREE.Scene();
    clearObjects(scene);

    addPitLadder(scene, { load: () => {} }, 2, 1, Math.PI / 2, 0, -0.8, 1.3);

    const ceilingHole = scene.children.find((c) => c.userData?.isCeilingHole);
    expect(ceilingHole).toBeTruthy();
    expect(ceilingHole.position.x).toBe(2 * CELL);
    expect(ceilingHole.position.z).toBe(1 * CELL);
    expect(ceilingHole.position.y).toBeGreaterThan(0);
    // Surround + ascending stone shaft + dark top cap
    expect(ceilingHole.children.length).toBe(3);
  });
});
