import { describe, it, expect } from 'vitest';
import WEAPONS_DATA from '../src/data/items/weapons.json';

describe('Vampiric Dagger weapon skill', () => {
  it('Crimson Drain heals 30% of the wielder\'s max HP (lifeStealMaxHpPct)', () => {
    const dagger = WEAPONS_DATA.find(w => w.name === 'Vampiric Dagger');
    expect(dagger).toBeDefined();
    expect(dagger.weaponSkill).toBeDefined();
    expect(dagger.weaponSkill.name).toBe('Crimson Drain');
    expect(dagger.weaponSkill.lifeStealMaxHpPct).toBe(0.3);
    expect(dagger.weaponSkill.guaranteedHit).toBe(true);
    expect(dagger.weaponSkill.guaranteedCrit).toBe(true);
  });
});
