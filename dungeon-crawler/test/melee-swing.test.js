import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import WEAPONS from '../src/data/items/weapons.json';
import { initSwordSwing, playSwordSwing, playShieldBash, resolveMeleeArchetype } from '../src/sword-swing.js';
import { tweenGroup } from '../src/player.js';

describe('melee weapon archetype resolution and 3D swing lifecycle', () => {
  it('routes every weapon type to the expected melee archetype', () => {
    expect(resolveMeleeArchetype(null, 'punch')).toEqual({ archetype: 'punch', twoHanded: false });
    expect(resolveMeleeArchetype({ name: 'Sword', weaponType: 'sword', slot: 'hand' }, 'swipe'))
      .toEqual({ archetype: 'sword', twoHanded: false });
    expect(resolveMeleeArchetype({ name: 'Elven Dagger', weaponType: 'dagger', slot: 'hand' }, 'swipe'))
      .toEqual({ archetype: 'dagger', twoHanded: false });
    expect(resolveMeleeArchetype({ name: 'Dwarven Axe', weaponType: 'axe', slot: 'hand' }, 'swipe'))
      .toEqual({ archetype: 'axe', twoHanded: false });
    expect(resolveMeleeArchetype({ name: 'Silver Mace', weaponType: 'mace', slot: 'hand' }, 'bash'))
      .toEqual({ archetype: 'mace', twoHanded: false });
    expect(resolveMeleeArchetype({ name: 'Flame Staff', weaponType: 'staff', slot: 'hand' }, 'bash'))
      .toEqual({ archetype: 'staff', twoHanded: false });

    // Two-handed variants
    expect(resolveMeleeArchetype({ name: 'Greatsword', weaponType: 'twoHanded', slot: 'bothHands' }, 'swipe'))
      .toEqual({ archetype: 'sword', twoHanded: true });
    expect(resolveMeleeArchetype({ name: 'Storm-Reaver Greataxe', weaponType: 'twoHanded', slot: 'bothHands' }, 'swipe'))
      .toEqual({ archetype: 'axe', twoHanded: true });
    expect(resolveMeleeArchetype({ name: 'War Hammer', weaponType: 'twoHanded', slot: 'bothHands' }, 'bash'))
      .toEqual({ archetype: 'mace', twoHanded: true });
    expect(resolveMeleeArchetype({ name: 'Tridant', weaponType: 'twoHanded', slot: 'bothHands' }, 'swipe'))
      .toEqual({ archetype: 'trident', twoHanded: true });
    expect(resolveMeleeArchetype({ name: 'Deepwater Trident', weaponType: 'twoHanded', slot: 'bothHands' }, 'swipe'))
      .toEqual({ archetype: 'trident', twoHanded: true });
  });

  it('plays and cleanly finishes 3D swings for every melee weapon archetype', () => {
    const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 100);
    initSwordSwing(camera);

    const sampleWeapons = [
      WEAPONS.find((w) => w.name === 'Sword'),
      WEAPONS.find((w) => w.name === 'Dagger'),
      WEAPONS.find((w) => w.name === 'Axe'),
      WEAPONS.find((w) => w.name === 'Greataxe'),
      WEAPONS.find((w) => w.name === 'Mace'),
      WEAPONS.find((w) => w.name === 'War Hammer'),
      WEAPONS.find((w) => w.name === 'Oak Staff'),
      WEAPONS.find((w) => w.name === 'Deepwater Trident'),
      null, // unarmed punch
    ];

    let now = performance.now();
    for (const def of sampleWeapons) {
      const atk = def ? def.attackType : 'punch';
      playSwordSwing('right', 0, def?.elementalDamage ? 0xe84a1f : null, atk, def);
      now += 600;
      tweenGroup.update(now);
    }

    playShieldBash('left', 0);
    now += 600;
    tweenGroup.update(now);

    // All pooled weapon roots & smears should be hidden after completion
    const visibleChildren = camera.children.filter((c) => c.visible);
    expect(visibleChildren.length).toBe(0);
  });

  it('plays empowered multi-hit weapon-skill swings and shields cleanly and hides on completion', () => {
    const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 100);
    initSwordSwing(camera);

    const gs = WEAPONS.find((w) => w.name === 'Greatsword');
    let now = performance.now();
    playSwordSwing('left', 0, null, 'swipe', gs, {
      isWeaponSkill: true,
      hitIndex: 0,
      totalHits: 2,
      accentColorHex: 0xf0c860,
    });
    playSwordSwing('left', 0, null, 'swipe', gs, {
      isWeaponSkill: true,
      hitIndex: 1,
      totalHits: 2,
      accentColorHex: 0xf0c860,
    });
    playShieldBash('right', 1, {
      isWeaponSkill: true,
      hitIndex: 0,
      totalHits: 1,
      accentColorHex: 0xffe074,
    });

    now += 800;
    tweenGroup.update(now);

    const visibleChildren = camera.children.filter((c) => c.visible);
    expect(visibleChildren.length).toBe(0);
  });
});
