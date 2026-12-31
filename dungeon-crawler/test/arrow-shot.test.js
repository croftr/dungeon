import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  initQuarks,
  updateQuarks,
  triggerArrowShotEffect,
} from '../src/quarks-intro.js';

describe('3D bow arrow and crossbow bolt shooting VFX', () => {
  it('flies plain and elemental arrows/bolts to monsters and cleans up cleanly', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(2, 1, 2);
    camera.lookAt(12, 1, 2);
    camera.updateMatrixWorld();

    initQuarks(scene, camera);

    // Plain wooden arrow (no PointLight)
    triggerArrowShotEffect(3, { hitType: 'monster', ammoType: 'arrow', ammoName: 'Wooden Arrows', memberIndex: 0 });
    // Plain silver crossbow bolt (no PointLight)
    triggerArrowShotEffect(3, { hitType: 'monster', ammoType: 'bolt', ammoName: 'Silver Bolts', memberIndex: 1 });
    // Elemental flame arrow (adds PointLight)
    triggerArrowShotEffect(4, { hitType: 'monster', ammoType: 'arrow', ammoName: 'Flame Arrows', elementId: 'fire', memberIndex: 2 });
    // Poison arrow (adds PointLight via damageType)
    triggerArrowShotEffect(2, { hitType: 'monster', ammoType: 'arrow', ammoName: 'Poison Arrows', damageType: 'poison', memberIndex: 3 });

    expect(scene.children.filter((c) => c.isPointLight).length).toBe(2);
    expect(scene.children.filter((c) => c.isGroup).length).toBe(4);

    // Advance simulation past flight time
    for (let i = 0; i < 40; i++) {
      updateQuarks(0.04);
    }

    expect(scene.children.filter((c) => c.isPointLight).length).toBe(0);
    expect(scene.children.filter((c) => c.isGroup).length).toBe(0);
  });

  it('embeds arrows/bolts into walls briefly to quiver, then removes and disposes them', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(2, 1, 2);
    camera.lookAt(12, 1, 2);
    camera.updateMatrixWorld();

    initQuarks(scene, camera);

    triggerArrowShotEffect(1.5, { hitType: 'wall', ammoType: 'bolt', ammoName: 'Ice Bolts', elementId: 'ice', memberIndex: 1 });

    // Fly until impact (~0.15s for 1.5 cells at speed 26)
    for (let i = 0; i < 8; i++) {
      updateQuarks(0.03);
    }
    // Still embedded in the wall during the 0.45s quiver window
    expect(scene.children.filter((c) => c.isGroup).length).toBe(1);

    // Advance past the quiver duration
    for (let i = 0; i < 25; i++) {
      updateQuarks(0.03);
    }
    expect(scene.children.filter((c) => c.isGroup).length).toBe(0);
    expect(scene.children.filter((c) => c.isPointLight).length).toBe(0);
  });
});
