import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import WEAPONS from '../src/data/items/weapons.json';
import SHIELDS from '../src/data/items/shields.json';
import MERCHANT from '../src/data/merchant.json';
import { BESPOKE_WEAPONS } from '../src/bespoke-weapons.js';
import {
  initSwordSwing,
  playSwordSwing,
  playShieldBash,
  resolveMeleeArchetype,
  resolveSwingVariant,
  resolveShieldShape,
} from '../src/sword-swing.js';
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

  it('defines shieldShape on every shield item and resolves round vs kite meshes for bash', () => {
    for (const shield of SHIELDS) {
      expect(['round', 'kite']).toContain(shield.shieldShape);
    }

    const roundShield = SHIELDS.find((s) => s.name === 'Wooden Shield');
    const kiteShield = SHIELDS.find((s) => s.name === "Warden's Shield");
    expect(resolveShieldShape(roundShield)).toBe('round');
    expect(resolveShieldShape(kiteShield)).toBe('kite');
    expect(resolveShieldShape(null)).toBe('kite');

    const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 100);
    initSwordSwing(camera);

    // Helper: find the single visible model index inside the first visible weapon root group
    const getVisibleModelIndex = () => {
      const activeRoot = camera.children.find((c) => c.isGroup && c.visible);
      if (!activeRoot) return -1;
      return activeRoot.children.findIndex((child) => child.visible);
    };

    let now = performance.now();

    // Bash with kite shield vs round shield should activate two different model indices
    playShieldBash('left', 0, null, kiteShield);
    const kiteModelIdx = getVisibleModelIndex();
    now += 600;
    tweenGroup.update(now);

    playShieldBash('left', 0, null, roundShield);
    const roundModelIdx = getVisibleModelIndex();
    expect(kiteModelIdx).toBeGreaterThanOrEqual(0);
    expect(roundModelIdx).toBeGreaterThanOrEqual(0);
    expect(roundModelIdx).not.toBe(kiteModelIdx);
    now += 600;
    tweenGroup.update(now);

    const visibleChildren = camera.children.filter((c) => c.visible);
    expect(visibleChildren.length).toBe(0);
  });

  it('resolves bespoke swingVariant models distinctly from their base archetype', () => {
    // Every swingVariant referenced in weapons.json must be registered in BESPOKE_WEAPONS
    for (const w of WEAPONS) {
      if (w.swingVariant) {
        expect(BESPOKE_WEAPONS).toHaveProperty(w.swingVariant);
        expect(resolveSwingVariant(w)).toBe(w.swingVariant);
      }
    }

    const goblinClub = WEAPONS.find((w) => w.name === 'Goblin Club');
    const warHammer = WEAPONS.find((w) => w.name === 'War Hammer');
    const mace = WEAPONS.find((w) => w.name === 'Mace');
    expect(goblinClub).toBeTruthy();
    expect(warHammer).toBeTruthy();
    expect(resolveSwingVariant(goblinClub)).toBe('goblin_club');
    expect(resolveSwingVariant(warHammer)).toBe('stone_warhammer');
    expect(resolveSwingVariant(mace)).toBeNull();
    expect(resolveSwingVariant({ name: 'Unknown', swingVariant: 'does_not_exist' })).toBeNull();
    expect(resolveSwingVariant(null)).toBeNull();

    // Goblin Club and War Hammer are available in the Quartermaster's shop
    expect(MERCHANT.stock).toContain('Goblin Club');
    expect(MERCHANT.stock).toContain('War Hammer');

    const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 100);
    initSwordSwing(camera);

    const getVisibleModelIndex = () => {
      const activeRoot = camera.children.find((c) => c.isGroup && c.visible);
      if (!activeRoot) return -1;
      return activeRoot.children.findIndex((child) => child.visible);
    };

    let now = performance.now();

    playSwordSwing('right', 0, null, 'bash', mace);
    const maceModelIdx = getVisibleModelIndex();
    now += 600;
    tweenGroup.update(now);

    playSwordSwing('right', 0, null, 'bash', goblinClub);
    const clubModelIdx = getVisibleModelIndex();
    now += 600;
    tweenGroup.update(now);

    playSwordSwing('right', 0, null, 'bash', warHammer);
    const warHammerModelIdx = getVisibleModelIndex();
    expect(maceModelIdx).toBeGreaterThanOrEqual(0);
    expect(clubModelIdx).toBeGreaterThanOrEqual(0);
    expect(warHammerModelIdx).toBeGreaterThanOrEqual(0);
    expect(clubModelIdx).not.toBe(maceModelIdx);
    expect(warHammerModelIdx).not.toBe(maceModelIdx);
    expect(warHammerModelIdx).not.toBe(clubModelIdx);
    now += 600;
    tweenGroup.update(now);

    const visibleChildren = camera.children.filter((c) => c.visible);
    expect(visibleChildren.length).toBe(0);
  });
});
