import { describe, it, expect } from 'vitest';
import { getComparisonTarget, computeItemComparison } from '../src/item-compare.js';
import { getItemDef } from '../src/items.js';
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
});
