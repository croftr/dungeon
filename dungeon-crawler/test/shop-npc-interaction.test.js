import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../src/blob-shadow.js', () => ({
  createBlobShadow: () => new THREE.Object3D(),
}));

import { CELL, cellToWorld } from '../src/map.js';
import { addShop, clearObjects, interactables, isShopAt } from '../src/objects.js';

describe('Barnaby / shop NPC clickability (Level 1 pit room)', () => {
  it('registers a solid invisible hitbox immediately with valid world matrices before the GLB loads', () => {
    const scene = new THREE.Scene();
    clearObjects(scene);

    const onGreeting = vi.fn();
    // Loader never resolves — simulates first-time network fetch in progress while fighting the mummy
    addShop(scene, { load: () => {} }, 4, 53, Math.PI, 0, 0, 'barnaby', '/npcs/monster-npc/idle.glb', {
      questNpcId: 'monster-npc',
      scale: 0.6,
      greetingModel: '/npcs/monster-npc/agree-gesture.glb',
      greetingAudio: ['/npcs/monster-npc/thank-you.mp3'],
      playOnce: true,
      onGreeting,
    });

    expect(isShopAt(53, 4)).toBe(true);
    expect(interactables.length).toBe(1);

    const hitMesh = interactables[0];
    expect(hitMesh.userData.isShop).toBe(true);
    expect(hitMesh.userData.shopType).toBe('barnaby');
    expect(hitMesh.userData.questNpcId).toBe('monster-npc');
    expect(hitMesh.userData.gridRow).toBe(53);
    expect(hitMesh.userData.gridCol).toBe(4);
    expect(hitMesh.visible).toBe(true);
    expect(hitMesh.material.visible).toBe(false);

    // Raycast from the pit landing tile (row 52, col 4) facing South (+Z, yaw = Math.PI)
    // WITHOUT calling scene.updateMatrixWorld() first — verifying addShop updates matrices itself.
    const pos = cellToWorld(52, 4);
    const cam = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 100);
    cam.position.set(pos.x, pos.y, pos.z);
    cam.rotation.order = 'YXZ';
    cam.rotation.y = Math.PI;
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();

    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(0, 0), cam);
    const hits = rc.intersectObjects(interactables, false);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].object.userData.questNpcId).toBe('monster-npc');

    // Triggering greetingCallback fires onGreeting once when playOnce is true
    hits[0].object.userData.greetingCallback();
    hits[0].object.userData.greetingCallback();
    expect(onGreeting).toHaveBeenCalledTimes(1);
  });

  it('mounts loaded meshes with frustumCulled=false and updated world matrices before pushing to interactables', () => {
    const scene = new THREE.Scene();
    clearObjects(scene);

    const mockMesh = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6), new THREE.MeshBasicMaterial());
    mockMesh.position.set(0, 0.7, 0);
    const mockGroup = new THREE.Group();
    mockGroup.add(mockMesh);

    const syncLoader = {
      load: (_url, onLoad) => onLoad({ scene: mockGroup, animations: [] }),
    };

    addShop(scene, syncLoader, 4, 53, Math.PI, 0, 0, 'barnaby', '/npcs/monster-npc/idle.glb', {
      questNpcId: 'monster-npc',
      scale: 0.6,
    });

    expect(mockMesh.frustumCulled).toBe(false);
    expect(interactables).toContain(mockMesh);

    // World matrix must already reflect (col 4 * CELL, 0, row 53 * CELL) without needing a render frame
    const worldPos = new THREE.Vector3();
    mockMesh.getWorldPosition(worldPos);
    expect(worldPos.x).toBeCloseTo(4 * CELL, 4);
    expect(worldPos.z).toBeCloseTo(53 * CELL, 4);
  });

  it('ignores stale async GLB callbacks after clearObjects', () => {
    const scene = new THREE.Scene();
    clearObjects(scene);

    let pendingCallback = null;
    const asyncLoader = {
      load: (_url, onLoad) => { pendingCallback = onLoad; },
    };

    addShop(scene, asyncLoader, 4, 53, Math.PI, 0, 0, 'barnaby', '/npcs/monster-npc/idle.glb');
    expect(interactables.length).toBe(1);

    clearObjects(scene);
    expect(interactables.length).toBe(0);

    // Resolve stale load after clearObjects
    const staleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.5), new THREE.MeshBasicMaterial());
    const staleGroup = new THREE.Group();
    staleGroup.add(staleMesh);
    pendingCallback({ scene: staleGroup, animations: [] });

    expect(interactables.length).toBe(0);
  });
});
