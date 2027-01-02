import { describe, it, expect } from 'vitest';
import { getComparisonTarget, computeItemComparison } from '../src/item-compare.js';
import { getItemDef, canDualWield, canEquipInLeftHand, resolveHandEquipSlot } from '../src/items.js';
import SETS_DATA from '../src/data/sets.json';

function makeMember(equipment = {}, job = 'warrior') {
  return {
    name: 'Alaric',
    job,
    equipment: {
      head: null,
      cloak: null,
      neck: null,
      chest: null,
      leftHand: null,
      rightHand: null,
      belt: null,
      hands: null,
      ring1: null,
      ring2: null,
      legs: null,
      feet: null,
      ammo: null,
      relic: null,
      ...equipment,
    },
  };
}

describe('item-compare', () => {
  it('returns null for non-equippable items (potions, custom, skills)', () => {
    const m = makeMember();
    expect(computeItemComparison(m, { name: 'Minor Healing Potion' })).toBeNull();
    expect(computeItemComparison(m, { name: 'Health', isCustom: true })).toBeNull();
    expect(computeItemComparison(m, { name: 'Warcry', isSkill: true })).toBeNull();
    expect(computeItemComparison(m, null)).toBeNull();
  });

  it('detects empty slot when nothing is equipped in target slot', () => {
    const m = makeMember();
    const cmp = computeItemComparison(m, { name: 'Mace', slot: 'hand' });
    expect(cmp).not.toBeNull();
    expect(cmp.isEmptySlot).toBe(true);
    expect(cmp.targetLabel).toBe('Right Hand');
    expect(cmp.equippedItems).toEqual([]);
  });

  it('detects identical item in target slot', () => {
    const m = makeMember({
      rightHand: { name: 'Mace', slot: 'hand' },
      leftHand: { name: 'Wooden Shield', slot: 'hand' },
    });
    const cmp = computeItemComparison(m, { name: 'Mace', slot: 'hand' });
    expect(cmp.isIdenticalItem).toBe(true);
    expect(cmp.isEmptySlot).toBe(false);
    expect(cmp.core).toEqual({});
  });

  it('compares 1H weapon against equipped 1H weapon with correct delta directions', () => {
    const m = makeMember({
      rightHand: { name: 'Mace', slot: 'hand' },
      leftHand: { name: 'Wooden Shield', slot: 'hand' },
    });
    // Silver Mace: baseDamage 18 vs Mace 15 (+3, better), weight 2 vs 2.2 (-0.2, better)
    const cmp = computeItemComparison(m, { name: 'Silver Mace', slot: 'hand' });
    expect(cmp.isEmptySlot).toBe(false);
    expect(cmp.isIdenticalItem).toBe(false);
    expect(cmp.equippedNames).toEqual(['Mace']);
    expect(cmp.core.baseDamage).toEqual({ delta: 3, better: true });
    expect(cmp.core.weight).toEqual({ delta: -0.2, better: true });
    expect(cmp.core.delay).toBeUndefined(); // both delay 2
    // Opposite ratings for side-by-side green/red highlighting
    expect(cmp.hoveredRatings.core.baseDamage).toBe('better');
    expect(cmp.equippedRatings.core.baseDamage).toBe('worse');
    expect(cmp.hoveredRatings.core.weight).toBe('better');
    expect(cmp.equippedRatings.core.weight).toBe('worse');
    expect(cmp.hoveredRatings.core.delay).toBeUndefined();
    expect(cmp.equippedRatings.core.delay).toBeUndefined();
  });

  it('compares HQ weapon against normal version of the same weapon', () => {
    const m = makeMember({
      rightHand: { name: 'Mace', slot: 'hand' },
      leftHand: { name: 'Wooden Shield', slot: 'hand' },
    });
    const cmp = computeItemComparison(m, { name: 'Mace', slot: 'hand', hq: true });
    expect(cmp.isIdenticalItem).toBe(false);
    expect(cmp.core.baseDamage.delta).toBeGreaterThan(0);
    expect(cmp.core.baseDamage.better).toBe(true);
  });

  it('compares leftHandOnly shields against leftHand even when rightHand is occupied', () => {
    const m = makeMember({
      rightHand: { name: 'Mace', slot: 'hand' },
      leftHand: { name: 'Wooden Shield', slot: 'hand' },
    });
    const cmp = computeItemComparison(m, { name: "Warden's Shield", slot: 'hand' });
    expect(cmp.targetLabel).toBe('Left Hand');
    expect(cmp.equippedNames).toEqual(['Wooden Shield']);
    expect(cmp.core.defence).toEqual({ delta: 1, better: true });
    expect(cmp.core.blockChance).toEqual({ delta: 15, better: true });
    expect(cmp.core.weight).toEqual({ delta: 1.5, better: false });
    // Heavier shield is worse on hovered card, lighter shield is better on equipped card
    expect(cmp.hoveredRatings.core.defence).toBe('better');
    expect(cmp.equippedRatings.core.defence).toBe('worse');
    expect(cmp.hoveredRatings.core.weight).toBe('worse');
    expect(cmp.equippedRatings.core.weight).toBe('better');
    expect(cmp.hoveredRatings.elementalResistances.fire).toBe('better');
    expect(cmp.equippedRatings.elementalResistances.fire).toBe('worse');
  });

  it('compares 2H weapon against 1H weapon + shield and surfaces lost shield defence/block', () => {
    const m = makeMember({
      rightHand: { name: 'Mace', slot: 'hand' },
      leftHand: { name: "Warden's Shield", slot: 'hand' },
    });
    const gsDef = getItemDef('Greatsword');
    expect(gsDef?.slot).toBe('bothHands');

    const cmp = computeItemComparison(m, { name: 'Greatsword', slot: 'bothHands' });
    expect(cmp.targetLabel).toBe('Both Hands');
    expect(cmp.equippedNames).toEqual(["Warden's Shield", 'Mace']);
    // Lost shield defence & block should appear in `lost`
    expect(cmp.lost.some((e) => e.label === 'Defence' && e.detail === '-2')).toBe(true);
    expect(cmp.lost.some((e) => e.label === 'Block' && e.detail === '-25%')).toBe(true);
    // Lost Sanctuary skill bonus and elemental resistances from Warden's Shield
    expect(cmp.lost.some((e) => e.label === 'Sanctuary')).toBe(true);
    expect(cmp.lost.some((e) => e.label === 'Fire Res')).toBe(true);
  });

  it('ignores spells in hand slots as empty', () => {
    const m = makeMember({
      rightHand: { name: 'Fireball', slot: 'spell' },
    });
    const target = getComparisonTarget(m, { name: 'Mace', slot: 'hand' });
    expect(target.equippedItems).toEqual([]);
    expect(target.targetLabel).toBe('Right Hand');
  });

  it('redirects ring comparison to free ring2 when ring1 is occupied', () => {
    const m = makeMember({
      ring1: { name: 'Copper Ring', slot: 'ring1' },
      ring2: null,
    });
    const cmp = computeItemComparison(m, { name: 'Silver Ring', slot: 'ring1' });
    if (cmp) {
      expect(cmp.isEmptySlot).toBe(true);
      expect(cmp.targetLabel).toBe('Ring');
    }
  });

  it('flags class-restricted items via canEquipByJob', () => {
    const mage = makeMember({ leftHand: { name: 'Wooden Shield', slot: 'hand' } }, 'mage');
    const cmp = computeItemComparison(mage, { name: 'Bronze Shield', slot: 'hand' });
    expect(cmp.canEquipByJob).toBe(false);
  });

  it('detects set-bonus completion and breaking when swapping a set piece', () => {
    const wizardSet = SETS_DATA.wizard;
    expect(wizardSet).toBeDefined();

    // Full set equipped -> swapping head to Iron Helm breaks Wizard's Regalia
    const fullWizard = makeMember({
      head: { name: "Wizard's Hat", slot: 'head' },
      chest: { name: "Wizard's Robe", slot: 'chest' },
      hands: { name: "Wizard's Gloves", slot: 'hands' },
      legs: { name: "Wizard's Leggings", slot: 'legs' },
      feet: { name: "Wizard's Boots", slot: 'feet' },
    }, 'wizard');
    const breakCmp = computeItemComparison(fullWizard, { name: 'Iron Helm', slot: 'head' });
    expect(breakCmp.setChanges.lost).toEqual([wizardSet.name]);
    expect(breakCmp.setChanges.gained).toEqual([]);

    // 4/5 equipped -> hovering Wizard's Hat completes Wizard's Regalia
    const partialWizard = makeMember({
      head: { name: 'Iron Helm', slot: 'head' },
      chest: { name: "Wizard's Robe", slot: 'chest' },
      hands: { name: "Wizard's Gloves", slot: 'hands' },
      legs: { name: "Wizard's Leggings", slot: 'legs' },
      feet: { name: "Wizard's Boots", slot: 'feet' },
    }, 'wizard');
    const gainCmp = computeItemComparison(partialWizard, { name: "Wizard's Hat", slot: 'head' });
    expect(gainCmp.setChanges.gained).toEqual([wizardSet.name]);
    expect(gainCmp.setChanges.lost).toEqual([]);
  });

  describe('arrows and bolts comparison', () => {
    it('compares arrows against currently equipped ammo only (ignoring ammoB)', () => {
      const m = makeMember({ ammo: { name: 'Wooden Arrows', slot: 'ammo' } }, 'ranger');
      m.ammoB = { name: 'Flame Arrows', slot: 'ammo' };

      const cmp = computeItemComparison(m, { name: 'Steel Arrows', slot: 'ammo' });
      expect(cmp).not.toBeNull();
      expect(cmp.targetLabel).toBe('Ammo');
      expect(cmp.equippedNames).toEqual(['Wooden Arrows']);
      expect(cmp.isEmptySlot).toBe(false);
      expect(cmp.isIdenticalItem).toBe(false);
      // Steel Arrows (1.5x, 1.2 kg) vs Wooden Arrows (1.0x, 1.0 kg)
      expect(cmp.core.damageModifier).toEqual({ delta: 0.5, better: true });
      expect(cmp.core.weight).toEqual({ delta: 0.2, better: false });
      expect(cmp.hoveredRatings.core.damageModifier).toBe('better');
      expect(cmp.equippedRatings.core.damageModifier).toBe('worse');
      expect(cmp.hoveredRatings.core.weight).toBe('worse');
      expect(cmp.equippedRatings.core.weight).toBe('better');
    });

    it('compares bolts against currently equipped bolts', () => {
      const m = makeMember({ ammo: { name: 'Wooden Bolts', slot: 'ammo' } }, 'ranger');
      const cmp = computeItemComparison(m, { name: 'Silver Bolts', slot: 'ammo' });
      expect(cmp).not.toBeNull();
      expect(cmp.targetLabel).toBe('Ammo');
      expect(cmp.equippedNames).toEqual(['Wooden Bolts']);
      expect(cmp.core.damageModifier).toEqual({ delta: 0.5, better: true });
      expect(cmp.hoveredRatings.core.damageModifier).toBe('better');
      expect(cmp.equippedRatings.core.damageModifier).toBe('worse');
    });

    it('compares elemental arrows and highlights elemental damage', () => {
      const m = makeMember({ ammo: { name: 'Ice Arrows', slot: 'ammo' } }, 'ranger');
      const cmp = computeItemComparison(m, { name: 'Flame Arrows', slot: 'ammo' });
      expect(cmp.hoveredRatings.elementalDamage.fire).toBe('better');
      expect(cmp.equippedRatings.elementalDamage.ice).toBe('better');
    });

    it('detects empty ammo slot even when ammoB is populated', () => {
      const m = makeMember({ ammo: null }, 'ranger');
      m.ammoB = { name: 'Wooden Arrows', slot: 'ammo' };
      const cmp = computeItemComparison(m, { name: 'Steel Arrows', slot: 'ammo' });
      expect(cmp.isEmptySlot).toBe(true);
      expect(cmp.targetLabel).toBe('Ammo');
      expect(cmp.equippedItems).toEqual([]);
    });

    it('detects identical equipped arrows/bolts', () => {
      const m = makeMember({ ammo: { name: 'Steel Bolts', slot: 'ammo' } }, 'ranger');
      const cmp = computeItemComparison(m, { name: 'Steel Bolts', slot: 'ammo' });
      expect(cmp.isIdenticalItem).toBe(true);
    });

    it('still excludes spellbooks in the ammo slot from comparison', () => {
      const m = makeMember({ ammo: { name: 'Spellbook', slot: 'ammo' } }, 'wizard');
      expect(computeItemComparison(m, { name: 'Seraphic Spellbook', slot: 'ammo' })).toBeNull();
    });
  });

  describe('dual-wielding 3-panel comparison', () => {
    it('compares an either-hand 1H weapon against BOTH equipped weapons with independent per-hand ratings', () => {
      const m = makeMember({
        rightHand: { name: 'Silver Mace', slot: 'hand' }, // 18 dmg, 2.0 kg
        leftHand: { name: 'Dagger', slot: 'hand' },       // 5 dmg, 0.4 kg
      });

      // Hovered Mace: 15 dmg (worse than Silver Mace, better than Dagger), 2.2 kg (heavier than both)
      const cmp = computeItemComparison(m, { name: 'Mace', slot: 'hand' });
      expect(cmp).not.toBeNull();
      expect(cmp.isDualWield).toBe(true);
      expect(cmp.isEmptySlot).toBe(false);
      expect(cmp.isIdenticalItem).toBe(false);
      expect(cmp.equippedItems).toHaveLength(2);
      expect(cmp.equippedNames).toEqual(['Silver Mace', 'Dagger']);
      expect(cmp.equippedSlotLabels).toEqual(['Right Hand', 'Left Hand']);

      // Independent per-card ratings:
      // Right Hand (Silver Mace 18 vs Mace 15): better dmg, lighter weight
      expect(cmp.equippedRatingsList).toHaveLength(2);
      expect(cmp.equippedRatingsList[0].core.baseDamage).toBe('better');
      expect(cmp.equippedRatingsList[0].core.weight).toBe('better');
      // Left Hand (Dagger 5 vs Mace 15): worse dmg, lighter weight
      expect(cmp.equippedRatingsList[1].core.baseDamage).toBe('worse');
      expect(cmp.equippedRatingsList[1].core.weight).toBe('better');

      // Hovered Mace: dmg is mixed (neutral), weight is worse than both ('worse')
      expect(cmp.hoveredRatings.core.baseDamage).toBeUndefined();
      expect(cmp.hoveredRatings.core.weight).toBe('worse');
    });

    it('marks hovered stat better when superior to both dual-wielded weapons', () => {
      const m = makeMember({
        rightHand: { name: 'Mace', slot: 'hand' },   // 15 dmg
        leftHand: { name: 'Dagger', slot: 'hand' },  // 5 dmg
      });

      // Silver Mace: 18 dmg > both 15 and 5
      const cmp = computeItemComparison(m, { name: 'Silver Mace', slot: 'hand' });
      expect(cmp.isDualWield).toBe(true);
      expect(cmp.hoveredRatings.core.baseDamage).toBe('better');
      expect(cmp.equippedRatingsList[0].core.baseDamage).toBe('worse');
      expect(cmp.equippedRatingsList[1].core.baseDamage).toBe('worse');
    });

    it('does not treat dual-wield compare as identical when only one hand matches', () => {
      const m = makeMember({
        rightHand: { name: 'Mace', slot: 'hand' },
        leftHand: { name: 'Dagger', slot: 'hand' },
      });
      const cmp = computeItemComparison(m, { name: 'Mace', slot: 'hand' });
      expect(cmp.isDualWield).toBe(true);
      expect(cmp.isIdenticalItem).toBe(false);
      expect(cmp.equippedItems).toHaveLength(2);
    });

    it('marks identical only when both dual-wielded hands match the hovered item', () => {
      const m = makeMember({
        rightHand: { name: 'Mace', slot: 'hand' },
        leftHand: { name: 'Mace', slot: 'hand' },
      });
      const cmp = computeItemComparison(m, { name: 'Mace', slot: 'hand' });
      expect(cmp.isDualWield).toBe(true);
      expect(cmp.isIdenticalItem).toBe(true);
    });

    it('compares rightHandOnly and leftHandOnly items against only their valid hand even while dual-wielding', () => {
      const m = makeMember({
        rightHand: { name: 'Mace', slot: 'hand' },
        leftHand: { name: 'Dagger', slot: 'hand' },
      });

      const bowCmp = computeItemComparison(m, { name: 'Longbow', slot: 'hand' });
      expect(bowCmp.isDualWield).toBe(false);
      expect(bowCmp.equippedNames).toEqual(['Mace']);

      const shieldCmp = computeItemComparison(m, { name: 'Wooden Shield', slot: 'hand' });
      expect(shieldCmp.isDualWield).toBe(false);
      expect(shieldCmp.equippedNames).toEqual(['Dagger']);
    });
  });

  describe('off-hand melee dual-wield restriction (Lumni only)', () => {
    it('allows only Lumni (War Dancer) to equip 1H melee weapons in leftHand', () => {
      const lumni = { ...makeMember({ rightHand: { name: 'Dagger', slot: 'hand' } }, 'War Dancer'), name: 'Lumni' };
      const alaric = makeMember({ rightHand: { name: 'Sword', slot: 'hand' } }, 'Paladin');
      const thorek = { ...makeMember({ rightHand: { name: 'Axe', slot: 'hand' } }, 'Warrior'), name: 'Thorek' };

      const daggerDef = getItemDef('Dagger');
      const maceDef = getItemDef('Mace');
      const shieldDef = getItemDef('Wooden Shield');
      const torchDef = getItemDef('Torch');
      const orbDef = getItemDef('Life Orb');

      expect(canDualWield(lumni)).toBe(true);
      expect(canDualWield(alaric)).toBe(false);
      expect(canDualWield(thorek)).toBe(false);

      // Lumni can equip a second melee weapon into her empty off-hand
      expect(canEquipInLeftHand(lumni, daggerDef)).toBe(true);
      expect(resolveHandEquipSlot(lumni, daggerDef)).toBe('leftHand');
      expect(getComparisonTarget(lumni, { name: 'Dagger', slot: 'hand' }).targetLabel).toBe('Left Hand');

      // Other characters cannot equip melee weapons into leftHand — equipping swaps rightHand instead
      expect(canEquipInLeftHand(alaric, maceDef)).toBe(false);
      expect(resolveHandEquipSlot(alaric, maceDef)).toBe('rightHand');
      expect(getComparisonTarget(alaric, { name: 'Mace', slot: 'hand' }).targetLabel).toBe('Right Hand');
      expect(computeItemComparison(alaric, { name: 'Mace', slot: 'hand' }).equippedNames).toEqual(['Sword']);

      expect(canEquipInLeftHand(thorek, daggerDef)).toBe(false);
      expect(resolveHandEquipSlot(thorek, daggerDef)).toBe('rightHand');

      // Shields, orbs, and Torch remain equippable in leftHand for everyone
      expect(canEquipInLeftHand(alaric, shieldDef)).toBe(true);
      expect(resolveHandEquipSlot(alaric, shieldDef)).toBe('leftHand');
      expect(canEquipInLeftHand(alaric, orbDef)).toBe(true);
      expect(resolveHandEquipSlot(alaric, orbDef)).toBe('leftHand');
      expect(canEquipInLeftHand(alaric, torchDef)).toBe(true);
      expect(resolveHandEquipSlot(alaric, torchDef)).toBe('leftHand');
    });
  });
});
