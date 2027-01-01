import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ITEMS, getItemDef } from '../src/items.js';
import {
  getWeaponSkillTheme,
  formatWeaponSkillEffects,
  resolveWeaponSkillVfxId,
  getWeaponSkillColorHex,
  WEAPON_SKILL_VFX_IDS,
} from '../src/weapon-skill-meta.js';
import { showWeaponSkillCallout } from '../src/dramatic-banner.js';
import { freshImport } from './helpers/fresh-modules.js';

describe('weapon-skill-meta: theme & effect formatting', () => {
  const skillItems = ITEMS.filter((it) => it?.weaponSkill);

  it('resolves a valid theme and at least one formatted effect row for every weaponSkill item', () => {
    expect(skillItems.length).toBeGreaterThan(30);
    for (const def of skillItems) {
      const theme = getWeaponSkillTheme(def);
      expect(theme, `theme missing for ${def.name}`).not.toBeNull();
      expect(theme.category).toBeTruthy();
      expect(theme.label).toBeTruthy();
      expect(theme.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(theme.rgb).toMatch(/^\d+, \d+, \d+$/);
      expect(theme.svg).toContain('<svg');

      const rows = formatWeaponSkillEffects(def.weaponSkill, def);
      expect(rows.length, `no tooltip effect rows for ${def.name} (${def.weaponSkill.name})`).toBeGreaterThan(0);
    }
  });

  it('categorizes elemental, spell, drain, venom, stun, flurry, and precision skills distinctly', () => {
    expect(getWeaponSkillTheme(getItemDef('Longbow')).category).toBe('fire');
    expect(getWeaponSkillTheme(getItemDef('Ice Dagger')).category).toBe('ice');
    expect(getWeaponSkillTheme(getItemDef('Elven Dagger')).category).toBe('lightning');
    expect(getWeaponSkillTheme(getItemDef('Deepwater Trident')).category).toBe('water');
    expect(getWeaponSkillTheme(getItemDef('Mace')).category).toBe('holy');
    expect(getWeaponSkillTheme(getItemDef('Dark Dagger')).category).toBe('dark');
    expect(getWeaponSkillTheme(getItemDef('Vampiric Dagger')).category).toBe('drain');
    expect(getWeaponSkillTheme(getItemDef('Poison Dagger')).category).toBe('poison');
    expect(getWeaponSkillTheme(getItemDef('Dwarven Axe')).category).toBe('stun');
    expect(getWeaponSkillTheme(getItemDef('Ogre Head Orb')).category).toBe('spell');
    expect(getWeaponSkillTheme(getItemDef('Oak Staff')).category).toBe('holy');
    expect(getWeaponSkillTheme(getItemDef('Flame Staff')).category).toBe('fire');
    expect(getWeaponSkillTheme(getItemDef('Nightcaw Staff')).category).toBe('dark');
    expect(getWeaponSkillTheme(getItemDef('Greatsword')).category).toBe('flurry');
    expect(getWeaponSkillTheme(getItemDef('Dwarf Crossbow')).category).toBe('precision');

    // Elemental weapons whose skill amplifies their own hits inherit their weapon theme
    expect(getWeaponSkillTheme(getItemDef('Flame Greataxe')).category).toBe('fire');
    expect(getWeaponSkillTheme(getItemDef('Ice Greataxe')).category).toBe('ice');
    expect(getWeaponSkillTheme(getItemDef('Coldblood Kris')).category).toBe('poison');
  });

  it('formats multi-hit, guaranteed crit, guaranteed hit, and multi-cast spell rows', () => {
    const gsRows = formatWeaponSkillEffects(getItemDef('Greatsword').weaponSkill, getItemDef('Greatsword'));
    expect(gsRows).toEqual([
      expect.objectContaining({ label: 'Multi-Hit', value: '×2 strikes' }),
    ]);

    const bowRows = formatWeaponSkillEffects(getItemDef('Sylvan Elderwood Bow').weaponSkill, getItemDef('Sylvan Elderwood Bow'));
    expect(bowRows).toEqual([
      expect.objectContaining({ label: 'Multi-Hit', value: '×3 shots' }),
    ]);

    const xbowRows = formatWeaponSkillEffects(getItemDef('Dwarf Crossbow').weaponSkill, getItemDef('Dwarf Crossbow'));
    expect(xbowRows).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Critical Hit', value: 'guaranteed' }),
      expect.objectContaining({ label: 'Accuracy', value: 'cannot miss' }),
    ]));

    const lifeStaffRows = formatWeaponSkillEffects(getItemDef('Life Staff').weaponSkill, getItemDef('Life Staff'));
    expect(lifeStaffRows).toEqual([
      expect.objectContaining({ label: 'Casts Banishment', value: '×2 · no mana' }),
    ]);
  });

  it('returns null theme for non-skill items', () => {
    expect(getWeaponSkillTheme(null)).toBeNull();
    expect(getWeaponSkillTheme({ name: 'Plain Stick' })).toBeNull();
  });

  it('resolves every non-spell weapon-skill item to a known VFX id and hex color', () => {
    const validSet = new Set(WEAPON_SKILL_VFX_IDS);
    for (const def of skillItems) {
      expect(typeof getWeaponSkillColorHex(def)).toBe('number');
      const vfxId = resolveWeaponSkillVfxId(def);
      if (def.weaponSkill.spell) {
        expect(vfxId).toBeNull();
      } else {
        expect(validSet.has(vfxId), `unknown/missing VFX "${vfxId}" for ${def.name}`).toBe(true);
      }
    }

    expect(resolveWeaponSkillVfxId(getItemDef('Vampiric Dagger'))).toBe('blood-drain');
    expect(resolveWeaponSkillVfxId(getItemDef('Poison Dagger'))).toBe('poison-strike');
    expect(resolveWeaponSkillVfxId(getItemDef('Coldblood Kris'))).toBe('poison-strike');
    expect(resolveWeaponSkillVfxId(getItemDef('Flame Dagger'))).toBe('fire-strike');
    expect(resolveWeaponSkillVfxId(getItemDef('Flame Greataxe'))).toBe('fire-strike');
    expect(resolveWeaponSkillVfxId(getItemDef('Longbow'))).toBe('fire-line');
    expect(resolveWeaponSkillVfxId(getItemDef('Bramblewood Buckler'))).toBe('roots-snare');
    expect(resolveWeaponSkillVfxId(getItemDef('Greatsword'))).toBe('physical-burst');
    expect(resolveWeaponSkillVfxId(getItemDef('Dwarven Axe'))).toBe('physical-burst');
    expect(resolveWeaponSkillVfxId(getItemDef('Sylvan Elderwood Bow'))).toBe('physical-burst');
    expect(resolveWeaponSkillVfxId(getItemDef('Ice Greataxe'))).toBe('ice-strike');
  });

  it('renders floating weapon-skill callout and impact flash, capped at 2 concurrent pills', () => {
    document.body.innerHTML = '';
    showWeaponSkillCallout('Alaric', getItemDef('Mace'));
    showWeaponSkillCallout('Elrond', getItemDef('Elven Dagger'));
    showWeaponSkillCallout('Korg', getItemDef('Flame Greataxe'));

    const stack = document.getElementById('wskill-callout-stack');
    const flash = document.getElementById('wskill-impact-flash');
    expect(stack).not.toBeNull();
    expect(flash).not.toBeNull();
    expect(flash.classList.contains('is-flashing')).toBe(true);
    expect(stack.children.length).toBe(2);
    expect(stack.lastElementChild.textContent).toContain('Flaming Rampage');
    expect(stack.lastElementChild.textContent).toContain('Korg');
    expect(stack.lastElementChild.querySelector('svg')).not.toBeNull();
    document.body.innerHTML = '';
  });
});

describe('party HUD weapon-skill indicator', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="party-panel"></div>';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders themed badge, ready glow, cooling fill, and hides duplicate badge on 2H secondary slot', async () => {
    const partyMod = await freshImport('src/party.js');
    partyMod.buildPartyPanel();

    const m = partyMod.party[0];
    Object.assign(m, {
      id: 0,
      isEmpty: false,
      isDead: false,
      name: 'Alaric',
      job: 'Warrior',
      hp: 50,
      hpMax: 50,
      mp: 20,
      mpMax: 20,
      sp: 40,
      spMax: 40,
      stats: { strength: 10, dex: 10, intelligence: 10, vitality: 10, resilience: 10 },
      equipment: {
        leftHand: { name: 'Flame Dagger' },
        rightHand: { name: 'Ice Dagger' },
      },
      cooldownTimers: {},
    });

    // Ready state for both hands
    partyMod.refreshPartyCards();
    const lhSlot = document.getElementById('slot-lh-0');
    const rhSlot = document.getElementById('slot-rh-0');
    const lhDot = lhSlot.querySelector('.weapon-skill-dot');
    const rhDot = rhSlot.querySelector('.weapon-skill-dot');

    expect(lhSlot.classList.contains('slot-wskill-ready')).toBe(true);
    expect(lhDot.classList.contains('is-ready')).toBe(true);
    expect(lhDot.dataset.wsCategory).toBe('fire');
    expect(lhDot.querySelector('.ws-glyph svg')).not.toBeNull();
    expect(lhSlot.style.getPropertyValue('--ws-color')).toBe('#ff6430');

    expect(rhSlot.classList.contains('slot-wskill-ready')).toBe(true);
    expect(rhDot.dataset.wsCategory).toBe('ice');
    expect(rhSlot.style.getPropertyValue('--ws-color')).toBe('#6ad2f5');

    // Put left-hand skill on cooldown (20s elapsed of 60s)
    partyMod.lastAttackTimes['0-left-wskill'] = performance.now() - 20000;
    partyMod.refreshPartyCards();
    expect(lhSlot.classList.contains('slot-wskill-ready')).toBe(false);
    expect(lhDot.classList.contains('is-cooling')).toBe(true);
    expect(lhDot.title).toContain('Recharging');
    const fill = lhDot.querySelector('.ws-cd-fill');
    expect(fill.style.getPropertyValue('--ws-fill-start')).not.toBe('');

    // Equip a 2H weapon (Greatsword) — primary left slot shows badge, secondary right slot hides duplicate
    m.equipment.leftHand = { name: 'Greatsword' };
    m.equipment.rightHand = null;
    delete partyMod.lastAttackTimes['0-left-wskill'];
    partyMod.refreshPartyCards();

    expect(lhDot.style.display).toBe('');
    expect(lhDot.dataset.wsCategory).toBe('flurry');
    expect(lhSlot.classList.contains('slot-wskill-ready')).toBe(true);
    expect(rhSlot.classList.contains('slot-has-wskill')).toBe(true);
    expect(rhSlot.classList.contains('slot-wskill-ready')).toBe(false);
    expect(rhDot.style.display).toBe('none');

    // Clean up any pending timer
    for (const k of Object.keys(m.cooldownTimers)) {
      clearTimeout(m.cooldownTimers[k]);
    }
  });
});
