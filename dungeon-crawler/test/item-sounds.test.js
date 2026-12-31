import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ITEMS } from '../src/items.js';
import { getItemSoundUrl, getItemSoundVolume } from '../src/audio.js';

describe('Item inventory movement sounds', () => {
  const physicalItems = ITEMS.filter(
    (it) => it.slot !== 'skill' && it.slot !== 'spell' && !it.isSpell && it.manaCost === undefined
  );

  it('assigns a sound URL to every physical inventory item', () => {
    const missing = physicalItems
      .filter((it) => !getItemSoundUrl(it.name, it.slot))
      .map((it) => `${it.name} (slot=${it.slot ?? ''})`);

    expect(missing).toEqual([]);
  });

  const hasPublicSounds = !process.env.CI && fs.existsSync(path.resolve('public', 'sounds'));

  it.skipIf(!hasPublicSounds)('resolves every assigned sound URL to an existing file in public/', () => {
    const urls = new Set(
      physicalItems.map((it) => getItemSoundUrl(it.name, it.slot)).filter(Boolean)
    );

    const missingFiles = [];
    for (const url of urls) {
      const rel = url.replace(/^\/+/, '');
      const fullPath = path.resolve('public', rel);
      if (!fs.existsSync(fullPath)) {
        missingFiles.push(rel);
      }
    }

    expect(missingFiles).toEqual([]);
  });

  it('maps representative items to their expected sound groups', () => {
    expect(getItemSoundUrl("Wizard's Robe")).toContain('/sounds/items/cloth.mp3');
    expect(getItemSoundUrl('Travelling Cloak')).toContain('/sounds/items/cloth.mp3');
    expect(getItemSoundUrl('Leather Boots')).toContain('/sounds/items/leather.mp3');
    expect(getItemSoundUrl('Leather Belt')).toContain('/sounds/items/leather.mp3');
    expect(getItemSoundUrl('Plate Cuirass')).toContain('/sounds/items/metal-armour.mp3');
    expect(getItemSoundUrl('Steel Vanguard Helm')).toContain('/sounds/items/metal-armour.mp3');
    expect(getItemSoundUrl('Sword')).toContain('/sounds/items/weapon-blade.mp3');
    expect(getItemSoundUrl('Dagger')).toContain('/sounds/items/weapon-blade.mp3');
    expect(getItemSoundUrl('War Hammer')).toContain('/sounds/items/weapon-blunt.mp3');
    expect(getItemSoundUrl('Mace')).toContain('/sounds/items/weapon-blunt.mp3');
    expect(getItemSoundUrl('Longbow')).toContain('/sounds/items/wood-bow.mp3');
    expect(getItemSoundUrl('Oak Staff')).toContain('/sounds/items/wood-bow.mp3');
    expect(getItemSoundUrl('Wooden Shield')).toContain('/sounds/items/wood-bow.mp3');
    expect(getItemSoundUrl('Bronze Shield')).toContain('/sounds/items/shield.mp3');
    expect(getItemSoundUrl('Steel Arrows')).toContain('/sounds/items/ammo.mp3');
    expect(getItemSoundUrl('Bronze Key')).toContain('/sounds/items/key.mp3');
    expect(getItemSoundUrl('Iron Ore')).toContain('/sounds/items/stone-ore.mp3');
    expect(getItemSoundUrl("Ogre's Head")).toContain('/sounds/items/organic-loot.mp3');
    expect(getItemSoundUrl('Rage Cap')).toContain('/sounds/actions/fungus.mp3');
    expect(getItemSoundUrl('Spellbook')).toContain('/sounds/book.mp3');
    expect(getItemSoundUrl('Savage Schematics')).toContain('/sounds/items/scroll.mp3');
    expect(getItemSoundUrl('Testament of Faith')).toContain('/sounds/items/relic.mp3');
    expect(getItemSoundUrl('Demon Essence')).toContain('/sounds/items/essence.mp3');
  });

  it('uses reduced volume for metal armour and shields while keeping default volume for other items', () => {
    expect(getItemSoundVolume('Plate Cuirass')).toBe(0.45);
    expect(getItemSoundVolume('Steel Vanguard Helm')).toBe(0.45);
    expect(getItemSoundVolume('Bronze Shield')).toBe(0.45);
    expect(getItemSoundVolume('Wooden Shield')).toBe(0.45);
    expect(getItemSoundVolume('Bramblewood Buckler')).toBe(0.45);
    expect(getItemSoundVolume('Sword')).toBe(0.8);
    expect(getItemSoundVolume('Longbow')).toBe(0.8);
    expect(getItemSoundVolume('Leather Boots')).toBe(0.8);
  });
});
