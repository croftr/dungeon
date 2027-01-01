import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ITEMS, getItemDef } from '../src/items.js';
import { resolveWeaponSkillSoundPlan } from '../src/audio.js';

describe('Weapon skill archetype audio routing', () => {
  const skillItems = ITEMS.filter((it) => it?.weaponSkill);

  it('produces at least one valid audio layer on hit 0 for every weapon-skill item', () => {
    expect(skillItems.length).toBeGreaterThan(30);
    for (const def of skillItems) {
      const hits = Math.max(1, def.weaponSkill.hits ?? 1);
      const isSpell = !!def.weaponSkill.spell;
      const plan = resolveWeaponSkillSoundPlan(def, { hitIndex: 0, totalHits: hits, isSpell });
      expect(plan.length, `empty sound plan for ${def.name}`).toBeGreaterThan(0);
      for (const layer of plan) {
        expect(layer.url).toMatch(/^\/sounds\/.+\.mp3$/);
        expect(layer.volume).toBeGreaterThan(0);
        expect(layer.playbackRate).toBeGreaterThan(0);
      }
    }
  });

  const hasPublicSounds = !process.env.CI && fs.existsSync(path.resolve('public', 'sounds'));

  it.skipIf(!hasPublicSounds)('resolves every planned weapon-skill sound URL (across all hits) to an existing file in public/', () => {
    const urls = new Set();
    for (const def of skillItems) {
      const hits = Math.max(1, def.weaponSkill.hits ?? 1);
      const isSpell = !!def.weaponSkill.spell;
      for (let i = 0; i < hits; i++) {
        for (const layer of resolveWeaponSkillSoundPlan(def, { hitIndex: i, totalHits: hits, isSpell })) {
          urls.add(layer.url);
        }
      }
    }
    const missing = [];
    for (const url of urls) {
      const rel = url.replace(/^\/+/, '');
      if (!fs.existsSync(path.resolve('public', rel))) {
        missing.push(rel);
      }
    }
    expect(missing).toEqual([]);
  });

  it('assigns distinct signature sounds across weapon-skill archetypes', () => {
    const primaryUrl = (name) => resolveWeaponSkillSoundPlan(getItemDef(name))[0]?.url;

    expect(primaryUrl('Longbow')).toBe('/sounds/actions/inferno.mp3');
    expect(primaryUrl('Flame Dagger')).toBe('/sounds/elements/fireball.mp3');
    expect(primaryUrl('Ice Dagger')).toBe('/sounds/elements/ice-attack.mp3');
    expect(primaryUrl('Elven Dagger')).toBe('/sounds/elements/lightening.mp3');
    expect(primaryUrl('Deepwater Trident')).toBe('/sounds/elements/water.mp3');
    expect(primaryUrl('Mace')).toBe('/sounds/actions/skills/holy.mp3');
    expect(primaryUrl('Dark Dagger')).toBe('/sounds/elements/dark.mp3');
    expect(primaryUrl('Poison Dagger')).toBe('/sounds/slime-pop.mp3');
    expect(primaryUrl('Vampiric Dagger')).toBe('/sounds/elements/dark.mp3');
    expect(primaryUrl('Dwarven Axe')).toBe('/sounds/actions/skills/render.mp3');
    expect(primaryUrl('Bramblewood Buckler')).toBe('/sounds/actions/shield-block1.mp3');
    expect(primaryUrl('Greatsword')).toBe('/sounds/actions/skills/haste.mp3');
    expect(primaryUrl('War Hammer')).toBe('/sounds/actions/skills/berserk.mp3');
    expect(primaryUrl('Dwarf Crossbow')).toBe('/sounds/crit1.mp3');

    // Long elemental clips must be onset-trimmed & duration-capped so they never drone
    const lightning = resolveWeaponSkillSoundPlan(getItemDef('Elven Dagger'))[0];
    expect(lightning.offset).toBeGreaterThanOrEqual(0.35);
    expect(lightning.maxDuration).toBeLessThanOrEqual(1.5);

    const ice = resolveWeaponSkillSoundPlan(getItemDef('Ice Dagger'));
    expect(ice.length).toBe(2); // ice-attack + shatter accent
    expect(ice[0].maxDuration).toBeLessThanOrEqual(1.5);
  });

  it('escalates pitch and tightens duration on multi-hit follow-up strikes', () => {
    const flameAxe = getItemDef('Flame Greataxe'); // hits: 3, fire
    const h0 = resolveWeaponSkillSoundPlan(flameAxe, { hitIndex: 0, totalHits: 3 })[0];
    const h1 = resolveWeaponSkillSoundPlan(flameAxe, { hitIndex: 1, totalHits: 3 })[0];
    const h2 = resolveWeaponSkillSoundPlan(flameAxe, { hitIndex: 2, totalHits: 3 })[0];

    expect(h1.playbackRate).toBeGreaterThan(h0.playbackRate);
    expect(h2.playbackRate).toBeGreaterThan(h1.playbackRate);
    expect(h1.maxDuration).toBeLessThan(h0.maxDuration);

    const bow = getItemDef('Sylvan Elderwood Bow'); // hits: 3, flurry
    const b1 = resolveWeaponSkillSoundPlan(bow, { hitIndex: 1, totalHits: 3 })[0];
    const b2 = resolveWeaponSkillSoundPlan(bow, { hitIndex: 2, totalHits: 3 })[0];
    expect(b2.playbackRate).toBeGreaterThan(b1.playbackRate);
  });

  it('respects explicit JSON sound overrides and keeps spell skills subtle', () => {
    const custom = {
      name: 'Test Blade',
      attackType: 'swipe',
      weaponSkill: { name: 'Custom Slash', sound: '/sounds/crit1.mp3', hits: 2 },
    };
    const c0 = resolveWeaponSkillSoundPlan(custom, { hitIndex: 0, totalHits: 2 })[0];
    const c1 = resolveWeaponSkillSoundPlan(custom, { hitIndex: 1, totalHits: 2 })[0];
    expect(c0.url).toBe('/sounds/crit1.mp3');
    expect(c1.url).toBe('/sounds/crit1.mp3');
    expect(c1.playbackRate).toBeGreaterThan(c0.playbackRate);

    // Spell-based weapon skill adds subtle shimmer only on cast 0
    const lifeStaff = getItemDef('Life Staff');
    const s0 = resolveWeaponSkillSoundPlan(lifeStaff, { hitIndex: 0, totalHits: 2, isSpell: true });
    const s1 = resolveWeaponSkillSoundPlan(lifeStaff, { hitIndex: 1, totalHits: 2, isSpell: true });
    expect(s0.length).toBe(1);
    expect(s0[0].volume).toBeLessThanOrEqual(0.4);
    expect(s1).toEqual([]);
  });
});
