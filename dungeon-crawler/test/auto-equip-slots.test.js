import { describe, it, expect } from 'vitest';
import { applyNodeBenefit, findEmptyActionSlot } from '../src/skill-tree.js';
import SKILLS_DATA from '../src/data/skills.json';

function makeMember(overrides = {}) {
  return {
    name: 'TestHero',
    skills: [],
    spells: [],
    equipment: {
      leftHand: null,
      rightHand: null,
      skill: null,
      skill2: null,
      skill3: null,
      skill4: null,
      skill5: null,
      skill6: null,
    },
    actionSlotTypes: {
      skill: 'any',
      skill2: 'any',
      skill3: 'any',
      skill4: 'any',
      skill5: 'any',
      skill6: 'any',
    },
    ...overrides,
  };
}

describe('Auto-equip newly learned skills and spells into empty party-panel slots', () => {
  const activeSkillName = Object.keys(SKILLS_DATA).find(k => !SKILLS_DATA[k].isPassive);
  const passiveSkillName = Object.keys(SKILLS_DATA).find(k => SKILLS_DATA[k].isPassive);

  it('auto-equips a new active skill into the next empty action slot when slot 1 is occupied', () => {
    const m = makeMember();
    m.equipment.skill = { name: 'Existing Skill', slot: 'skill' };

    applyNodeBenefit(m, { type: 'skill', benefit: { skill: activeSkillName } });

    expect(m.equipment.skill.name).toBe('Existing Skill');
    expect(m.equipment.skill2?.name).toBe(activeSkillName);
    expect(m.equipment.skill2?.slot).toBe('skill');
  });

  it('skips slots restricted to a different type (e.g. potion) and uses the next compatible slot', () => {
    const m = makeMember();
    m.equipment.skill = { name: 'Existing Skill', slot: 'skill' };
    m.actionSlotTypes.skill2 = 'potion';
    m.actionSlotTypes.skill3 = 'healing';

    applyNodeBenefit(m, { type: 'skill', benefit: { skill: activeSkillName } });

    expect(m.equipment.skill2).toBeNull();
    expect(m.equipment.skill3).toBeNull();
    expect(m.equipment.skill4?.name).toBe(activeSkillName);
  });

  it('does not auto-equip passive skills into action slots', () => {
    const m = makeMember();
    applyNodeBenefit(m, { type: 'skill', benefit: { skill: passiveSkillName } });

    expect(m.equipment.skill).toBeNull();
    expect(m.equipment.skill2).toBeNull();
  });

  it('leaves slots untouched when all 6 party-panel action slots are full', () => {
    const m = makeMember();
    for (const k of ['skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6']) {
      m.equipment[k] = { name: `Filled-${k}`, slot: 'skill' };
    }

    applyNodeBenefit(m, { type: 'skill', benefit: { skill: activeSkillName } });

    for (const k of ['skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6']) {
      expect(m.equipment[k].name).toBe(`Filled-${k}`);
    }
  });

  it('prefers an empty slot explicitly typed for a spell type before falling back to any', () => {
    const m = makeMember();
    m.actionSlotTypes.skill = 'any';
    m.actionSlotTypes.skill3 = 'healing';

    expect(findEmptyActionSlot(m, 'healing')).toBe('skill3');
    expect(findEmptyActionSlot(m, 'direct-damage')).toBe('skill');
  });
});
