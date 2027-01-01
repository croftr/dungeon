// ─────────────────────────────────────────────────────────────────────────────
//  ITEM COMPARISON HELPER
//
//  Pure logic for comparing a hovered inventory weapon/armour/accessory item
//  against what a party member currently has equipped in the target slot(s).
//  Mirrors `_equipItem` slot-resolution rules in equipment.js so deltas always
//  reflect what clicking the item will actually replace.
// ─────────────────────────────────────────────────────────────────────────────

import { getItemDef, canUseItemByJob } from './items.js';
import { getHqWeaponDamageBonus, getHqDefenceBonus, hqDisplayName } from './crafting.js';
import { ELEMENTS } from './elements.js';
import { STATUS_EFFECT_DEFS } from './status-effects.js';
import SETS_DATA from './data/sets.json';

const EQUIPPABLE_SLOTS = new Set([
  'head', 'cloak', 'neck', 'chest',
  'leftHand', 'rightHand', 'hand', 'bothHands',
  'belt', 'hands',
  'ring1', 'ring2',
  'legs', 'feet', 'ammo', 'relic',
]);

const SLOT_DISPLAY_LABELS = {
  head: 'Head',
  cloak: 'Cloak',
  neck: 'Neck',
  chest: 'Chest',
  leftHand: 'Left Hand',
  rightHand: 'Right Hand',
  bothHands: 'Both Hands',
  belt: 'Belt',
  hands: 'Gauntlets',
  ring1: 'Ring',
  ring2: 'Ring',
  legs: 'Legs',
  feet: 'Feet',
  ammo: 'Ammo',
  relic: 'Relic',
};

const STAT_LABELS = {
  hp: 'Max HP',
  mp: 'Max MP',
  sp: 'Max SP',
  strength: 'Strength',
  dexterity: 'Dexterity',
  vitality: 'Vitality',
  intelligence: 'Intelligence',
  resilience: 'Resilience',
};

const SKILL_BONUS_LABELS = {
  all: 'All Skills',
  healing: 'Healing',
  buff: 'Buff',
  debuff: 'Debuff',
  fire: 'Fire Magic',
  elementalSpellDamage: 'Elemental Spell Dmg',
};

function _formatDisplayName(item) {
  if (!item) return '';
  return item.hq ? hqDisplayName(item.name) : item.name;
}

function _isPhysicalEquipped(item) {
  return item != null && item.slot !== 'spell';
}

function _isDualWielding(eq) {
  const rh = eq?.rightHand;
  const lh = eq?.leftHand;
  if (!_isPhysicalEquipped(rh) || !_isPhysicalEquipped(lh)) return false;
  if (rh.slot === 'bothHands' || lh.slot === 'bothHands') return false;
  const rhDef = getItemDef(rh.name);
  const lhDef = getItemDef(lh.name);
  if (!rhDef || !lhDef) return false;
  if (rhDef.weaponType === 'shield' || rhDef.weaponType === 'orb') return false;
  if (lhDef.leftHandOnly || lhDef.weaponType === 'shield' || lhDef.weaponType === 'orb') return false;
  return true;
}

function _roundClean(n) {
  return Math.round(n * 100) / 100;
}

function _effectiveBaseDamage(item, def) {
  if (!def || def.baseDamage == null) return null;
  return def.baseDamage + (item?.hq ? getHqWeaponDamageBonus(def) : 0);
}

function _effectiveDefence(item, def) {
  if (!def || def.defence == null || def.defence <= 0) return 0;
  return def.defence + (item?.hq ? getHqDefenceBonus(def) : 0);
}

function _normalizeFamilyBonus(fb) {
  const map = {};
  if (!fb) return map;
  if (Array.isArray(fb)) {
    for (const { family, bonus } of fb) {
      if (family && typeof bonus === 'number') {
        map[family] = (map[family] ?? 0) + bonus;
      }
    }
  } else if (typeof fb === 'object') {
    for (const [family, bonus] of Object.entries(fb)) {
      if (typeof bonus === 'number') {
        map[family] = (map[family] ?? 0) + bonus;
      }
    }
  }
  return map;
}

function _computeActiveSets(equipment) {
  const active = new Set();
  if (!equipment) return active;
  for (const [setId, setDef] of Object.entries(SETS_DATA)) {
    const slots = setDef.slots || [];
    if (slots.length === 0) continue;
    const allMatch = slots.every((slot) => {
      const it = equipment[slot];
      if (!it) return false;
      const d = getItemDef(it.name);
      return d?.set === setId;
    });
    if (allMatch) active.add(setId);
  }
  return active;
}

/**
 * Determine which equipped item(s) on `member` would be displaced if `item`
 * were equipped. Returns null if `item` is not an equippable gear item.
 */
export function getComparisonTarget(member, item) {
  if (!member || !item || item.isSkill || item.isCustom || item.isStatusEffect) return null;
  const def = getItemDef(item.name);
  if (!def) return null;
  if (def.type === 'potion' || def.type === 'spellbook' || def.type === 'stance-tome' || def.type === 'trapper-manual' || def.isSpellBook) {
    return null;
  }

  const slot = def.slot ?? item.slot;
  if (!EQUIPPABLE_SLOTS.has(slot)) return null;
  if (slot === 'ammo' && def.ammoType !== 'arrow' && def.ammoType !== 'bolt') return null;

  const eq = member.equipment || {};

  if (slot === 'bothHands') {
    const slotsAndItems = [
      { key: 'leftHand', item: eq.leftHand },
      { key: 'rightHand', item: eq.rightHand },
    ].filter((entry) => _isPhysicalEquipped(entry.item));
    const deduped = slotsAndItems.filter(
      (entry, idx) => entry.item.slot !== 'bothHands' || slotsAndItems.findIndex((x) => x.item.slot === 'bothHands') === idx
    );
    const equippedItems = deduped.map((entry) => entry.item);
    const equippedSlotLabels = deduped.map((entry) =>
      entry.item.slot === 'bothHands' ? SLOT_DISPLAY_LABELS.bothHands : SLOT_DISPLAY_LABELS[entry.key]
    );
    return {
      targetLabel: SLOT_DISPLAY_LABELS.bothHands,
      targetSlots: ['leftHand', 'rightHand'],
      equippedItems,
      equippedSlotLabels,
      isDualWield: false,
    };
  }

  if (slot === 'hand') {
    const rh = eq.rightHand;
    const lh = eq.leftHand;

    // Dual-wielding: compare an either-hand 1H weapon against BOTH equipped weapons
    if (!def.leftHandOnly && !def.rightHandOnly && _isDualWielding(eq)) {
      return {
        targetLabel: SLOT_DISPLAY_LABELS.bothHands,
        targetSlots: ['rightHand', 'leftHand'],
        equippedItems: [rh, lh],
        equippedSlotLabels: [SLOT_DISPLAY_LABELS.rightHand, SLOT_DISPLAY_LABELS.leftHand],
        isDualWield: true,
      };
    }

    let targetSlot;
    if (def.leftHandOnly) {
      targetSlot = 'leftHand';
    } else if (def.rightHandOnly) {
      targetSlot = 'rightHand';
    } else if (!_isPhysicalEquipped(rh)) {
      targetSlot = 'rightHand';
    } else if (!_isPhysicalEquipped(lh)) {
      targetSlot = 'leftHand';
    } else {
      targetSlot = 'rightHand';
    }

    const worn = eq[targetSlot];
    const equippedItems = _isPhysicalEquipped(worn) ? [worn] : [];
    const targetSlots = worn?.slot === 'bothHands' ? ['leftHand', 'rightHand'] : [targetSlot];
    const equippedSlotLabels = equippedItems.length
      ? [SLOT_DISPLAY_LABELS[worn?.slot === 'bothHands' ? 'bothHands' : targetSlot]]
      : [];
    return {
      targetLabel: SLOT_DISPLAY_LABELS[targetSlot],
      targetSlots,
      equippedItems,
      equippedSlotLabels,
      isDualWield: false,
    };
  }

  if (slot === 'ring1' || slot === 'ring2') {
    const other = slot === 'ring1' ? 'ring2' : 'ring1';
    let targetSlot = slot;
    if (eq[slot] != null && eq[other] == null) {
      targetSlot = other;
    }
    const worn = eq[targetSlot];
    const equippedItems = _isPhysicalEquipped(worn) ? [worn] : [];
    return {
      targetLabel: SLOT_DISPLAY_LABELS[targetSlot],
      targetSlots: [targetSlot],
      equippedItems,
      equippedSlotLabels: equippedItems.length ? [SLOT_DISPLAY_LABELS[targetSlot]] : [],
      isDualWield: false,
    };
  }

  // Single-slot armour / accessory / ammo / dedicated hand slot
  const worn = eq[slot];
  const equippedItems = _isPhysicalEquipped(worn) ? [worn] : [];
  const targetSlots = worn?.slot === 'bothHands' ? ['leftHand', 'rightHand'] : [slot];
  const slotLabel = SLOT_DISPLAY_LABELS[slot] ?? slot;
  return {
    targetLabel: slotLabel,
    targetSlots,
    equippedItems,
    equippedSlotLabels: equippedItems.length
      ? [worn?.slot === 'bothHands' ? SLOT_DISPLAY_LABELS.bothHands : slotLabel]
      : [],
    isDualWield: false,
  };
}

function _combineRatingValues(values) {
  let hasBetter = false;
  let hasWorse = false;
  for (const v of values) {
    if (v === 'better') hasBetter = true;
    else if (v === 'worse') hasWorse = true;
  }
  if (hasBetter && !hasWorse) return 'better';
  if (hasWorse && !hasBetter) return 'worse';
  return null;
}

function _mergeHoveredRatings(ratingsList) {
  const merged = {
    core: {},
    statBonuses: {},
    skillBonuses: {},
    elementalResistances: {},
    elementalDamage: {},
    familyBonus: {},
    skillDurationBonusMs: _combineRatingValues(ratingsList.map((r) => r.skillDurationBonusMs)),
    trapDisarmBonus: _combineRatingValues(ratingsList.map((r) => r.trapDisarmBonus)),
  };

  for (const mapKey of ['core', 'statBonuses', 'skillBonuses', 'elementalResistances', 'elementalDamage', 'familyBonus']) {
    const keys = new Set();
    for (const r of ratingsList) {
      for (const k of Object.keys(r[mapKey] || {})) keys.add(k);
    }
    for (const k of keys) {
      const combined = _combineRatingValues(ratingsList.map((r) => r[mapKey]?.[k]));
      if (combined) merged[mapKey][k] = combined;
    }
  }

  return merged;
}

function _compareAgainstEquippedDefs(hoveredItem, def, equippedDefs, staminaScale) {
  // Primary offensive comparison target: when replacing 1H + Shield with 2H,
  // compare Attack Power / Delay / SP against the primary weapon (not weapon + shield summed).
  const offensiveCandidates = equippedDefs
    .filter((e) => e.def.baseDamage != null)
    .sort((a, b) => {
      // Prefer non-shield weapon, then higher baseDamage
      const aShield = a.def.weaponType === 'shield' ? 1 : 0;
      const bShield = b.def.weaponType === 'shield' ? 1 : 0;
      if (aShield !== bShield) return aShield - bShield;
      return (_effectiveBaseDamage(b.item, b.def) ?? 0) - (_effectiveBaseDamage(a.item, a.def) ?? 0);
    });
  const primaryWeapon = offensiveCandidates[0] ?? null;

  const core = {};

  // Attack Power (higher is better)
  const candDmg = _effectiveBaseDamage(hoveredItem, def);
  const eqDmg = primaryWeapon ? _effectiveBaseDamage(primaryWeapon.item, primaryWeapon.def) : null;
  if (candDmg != null || eqDmg != null) {
    const delta = _roundClean((candDmg ?? 0) - (eqDmg ?? 0));
    if (delta !== 0) {
      core.baseDamage = { delta, better: delta > 0 };
    }
  }

  // Ammo Damage Multiplier (higher is better)
  const candDmgMod = def.damageModifier != null ? def.damageModifier : null;
  const eqDmgModEntry = equippedDefs.find((e) => e.def.damageModifier != null);
  const eqDmgMod = eqDmgModEntry ? eqDmgModEntry.def.damageModifier : null;
  if (candDmgMod != null && eqDmgMod != null) {
    const delta = _roundClean(candDmgMod - eqDmgMod);
    if (delta !== 0) {
      core.damageModifier = { delta, better: delta > 0 };
    }
  }

  // SP / Attack (lower is better) — scaled to match displayed SP cost
  const candSp = def.staminaDrain != null ? def.staminaDrain * 5 * staminaScale : null;
  const eqSp = primaryWeapon?.def.staminaDrain != null ? primaryWeapon.def.staminaDrain * 5 * staminaScale : null;
  if (candSp != null && eqSp != null) {
    const delta = _roundClean(candSp - eqSp);
    if (delta !== 0) {
      core.staminaDrain = { delta, better: delta < 0 };
    }
  }

  // Attack Delay (lower is better)
  const candDelay = def.delay != null ? def.delay : null;
  const eqDelay = primaryWeapon?.def.delay != null ? primaryWeapon.def.delay : null;
  if (candDelay != null && eqDelay != null) {
    const delta = _roundClean(candDelay - eqDelay);
    if (delta !== 0) {
      core.delay = { delta, better: delta < 0 };
    }
  }

  // Defence (cumulative across displaced slots, higher is better)
  const candDef = _effectiveDefence(hoveredItem, def);
  const eqDef = equippedDefs.reduce((sum, e) => sum + _effectiveDefence(e.item, e.def), 0);
  if (candDef > 0 || eqDef > 0) {
    const delta = _roundClean(candDef - eqDef);
    if (delta !== 0) {
      core.defence = { delta, better: delta > 0 };
    }
  }

  // Block Chance (cumulative across displaced slots, higher is better)
  const candBlock = def.blockChance != null && def.blockChance > 0 ? def.blockChance : 0;
  const eqBlock = equippedDefs.reduce(
    (sum, e) => sum + (e.def.blockChance != null && e.def.blockChance > 0 ? e.def.blockChance : 0),
    0
  );
  if (candBlock > 0 || eqBlock > 0) {
    const delta = _roundClean(candBlock - eqBlock);
    if (delta !== 0) {
      core.blockChance = { delta, better: delta > 0 };
    }
  }

  // Weight (cumulative across displaced slots, lower is better)
  const candWeight = def.weight ?? 0;
  const eqWeight = equippedDefs.reduce((sum, e) => sum + (e.def.weight ?? 0), 0);
  {
    const delta = _roundClean(candWeight - eqWeight);
    if (delta !== 0) {
      core.weight = { delta, better: delta < 0 };
    }
  }

  // ── Aggregate bonus maps from equipped items ────────────────────────────
  const eqStatBonuses = {};
  const eqSkillBonuses = {};
  const eqElemRes = {};
  const eqElemDmg = {};
  const eqFamilyBonus = {};
  let eqSkillDurationMs = 0;
  let eqTrapDisarm = 0;
  const eqOnHit = new Map(); // effectId -> { chance, amount }
  const eqWeaponSkills = [];
  let eqHasHpRegen = null;

  for (const { def: ed } of equippedDefs) {
    if (ed.statBonuses) {
      for (const [k, v] of Object.entries(ed.statBonuses)) {
        if (v) eqStatBonuses[k] = (eqStatBonuses[k] ?? 0) + v;
      }
    }
    if (ed.skillBonuses) {
      for (const [k, v] of Object.entries(ed.skillBonuses)) {
        if (v) eqSkillBonuses[k] = (eqSkillBonuses[k] ?? 0) + v;
      }
    }
    if (ed.elementalResistances) {
      for (const [k, v] of Object.entries(ed.elementalResistances)) {
        if (v) eqElemRes[k] = (eqElemRes[k] ?? 0) + v;
      }
    }
    if (ed.elementalDamage) {
      for (const [k, v] of Object.entries(ed.elementalDamage)) {
        if (v) eqElemDmg[k] = (eqElemDmg[k] ?? 0) + v;
      }
    }
    const fb = _normalizeFamilyBonus(ed.familyBonus);
    for (const [k, v] of Object.entries(fb)) {
      if (v) eqFamilyBonus[k] = (eqFamilyBonus[k] ?? 0) + v;
    }
    if (ed.skillDurationBonusMs) eqSkillDurationMs += ed.skillDurationBonusMs;
    if (ed.trapDisarmBonus) eqTrapDisarm += ed.trapDisarmBonus;
    if (ed.hpRegen?.amount > 0 && ed.hpRegen?.interval > 0) eqHasHpRegen = ed.hpRegen;
    if (Array.isArray(ed.onHitEffects)) {
      for (const eff of ed.onHitEffects) {
        eqOnHit.set(eff.effectId, eff);
      }
    }
    if (ed.weaponSkill?.name) {
      eqWeaponSkills.push(ed.weaponSkill.name);
    }
  }

  const candStatBonuses = def.statBonuses || {};
  const candSkillBonuses = def.skillBonuses || {};
  const candElemRes = def.elementalResistances || {};
  const candElemDmg = def.elementalDamage || {};
  const candFamilyBonus = _normalizeFamilyBonus(def.familyBonus);
  const candSkillDurationMs = def.skillDurationBonusMs ?? 0;
  const candTrapDisarm = def.trapDisarmBonus ?? 0;

  const statBonuses = {};
  const skillBonuses = {};
  const elementalResistances = {};
  const elementalDamage = {};
  const familyBonus = {};
  const lost = [];

  // If hovered item doesn't display Defence or Block rows, surface lost values in `lost`
  if (candDef === 0 && eqDef > 0) {
    lost.push({ label: 'Defence', detail: `-${eqDef}` });
  }
  if (candBlock === 0 && eqBlock > 0) {
    lost.push({ label: 'Block', detail: `-${eqBlock}%` });
  }

  // Stat bonuses diff
  const allStats = new Set([...Object.keys(candStatBonuses), ...Object.keys(eqStatBonuses)]);
  for (const stat of allStats) {
    const cv = candStatBonuses[stat] ?? 0;
    const ev = eqStatBonuses[stat] ?? 0;
    const delta = _roundClean(cv - ev);
    if (cv !== 0) {
      if (delta !== 0) statBonuses[stat] = delta;
    } else if (ev !== 0) {
      const label = STAT_LABELS[stat] ?? (stat.charAt(0).toUpperCase() + stat.slice(1));
      const sign = delta > 0 ? '+' : '';
      lost.push({ label, detail: `${sign}${delta}`, better: delta > 0 });
    }
  }

  // Skill bonuses diff
  const allSkillKeys = new Set([...Object.keys(candSkillBonuses), ...Object.keys(eqSkillBonuses)]);
  for (const key of allSkillKeys) {
    const cv = candSkillBonuses[key] ?? 0;
    const ev = eqSkillBonuses[key] ?? 0;
    const delta = _roundClean(cv - ev);
    if (cv !== 0) {
      if (delta !== 0) skillBonuses[key] = delta;
    } else if (ev !== 0) {
      const label = SKILL_BONUS_LABELS[key] ?? key;
      const detail = key === 'elementalSpellDamage'
        ? `${delta > 0 ? '+' : ''}${Math.round(delta * 100)}%`
        : `${delta > 0 ? '+' : ''}${delta}`;
      lost.push({ label, detail, better: delta > 0 });
    }
  }

  // Skill duration & trap disarm
  const skillDurationBonusMs = _roundClean(candSkillDurationMs - eqSkillDurationMs);
  if (candSkillDurationMs === 0 && eqSkillDurationMs !== 0) {
    lost.push({ label: 'Skill Duration', detail: `-${_roundClean(eqSkillDurationMs / 1000)}s` });
  }
  const trapDisarmBonus = _roundClean(candTrapDisarm - eqTrapDisarm);
  if (candTrapDisarm === 0 && eqTrapDisarm !== 0) {
    lost.push({ label: 'Disarm Trap', detail: `-${Math.round(eqTrapDisarm * 100)}%` });
  }

  // HP Regen lost
  const candHasHpRegen = def.hpRegen?.amount > 0 && def.hpRegen?.interval > 0;
  if (!candHasHpRegen && eqHasHpRegen) {
    lost.push({ label: 'HP Regen', detail: `-${eqHasHpRegen.amount}/${eqHasHpRegen.interval}s` });
  }

  // Elemental resistances diff
  const allElemRes = new Set([...Object.keys(candElemRes), ...Object.keys(eqElemRes)]);
  for (const elem of allElemRes) {
    const cv = candElemRes[elem] ?? 0;
    const ev = eqElemRes[elem] ?? 0;
    const delta = Math.round(cv - ev);
    if (cv !== 0) {
      if (delta !== 0) elementalResistances[elem] = delta;
    } else if (ev !== 0) {
      const elemName = ELEMENTS[elem]?.name ?? elem;
      lost.push({
        label: `${elemName} Res`,
        detail: `${delta > 0 ? '+' : ''}${delta}%`,
        better: delta > 0,
      });
    }
  }

  // Elemental damage diff
  const allElemDmg = new Set([...Object.keys(candElemDmg), ...Object.keys(eqElemDmg)]);
  for (const key of allElemDmg) {
    const cv = candElemDmg[key] ?? 0;
    const ev = eqElemDmg[key] ?? 0;
    const delta = _roundClean(cv - ev);
    if (cv !== 0) {
      if (delta !== 0) elementalDamage[key] = delta;
    } else if (ev !== 0) {
      const isPercent = key.endsWith('Percent');
      const elem = isPercent ? key.slice(0, -7) : key;
      const elemName = ELEMENTS[elem]?.name ?? (elem.charAt(0).toUpperCase() + elem.slice(1));
      lost.push({
        label: `${elemName} Dmg`,
        detail: isPercent ? `${delta}%` : `${delta}`,
        better: delta > 0,
      });
    }
  }

  // Family bonus diff
  const allFamilies = new Set([...Object.keys(candFamilyBonus), ...Object.keys(eqFamilyBonus)]);
  for (const fam of allFamilies) {
    const cv = candFamilyBonus[fam] ?? 0;
    const ev = eqFamilyBonus[fam] ?? 0;
    const delta = _roundClean(cv - ev);
    if (cv !== 0) {
      if (delta !== 0) familyBonus[fam] = delta;
    } else if (ev !== 0) {
      const label = `vs. ${fam.charAt(0).toUpperCase() + fam.slice(1)}s`;
      lost.push({ label, detail: `${delta} dmg`, better: delta > 0 });
    }
  }

  // On-hit effects lost (present on equipped, absent on candidate)
  const candOnHitIds = new Set((def.onHitEffects || []).map((e) => e.effectId));
  for (const [effectId] of eqOnHit.entries()) {
    if (!candOnHitIds.has(effectId)) {
      const name = effectId === 'lifesteal'
        ? 'Lifesteal'
        : (STATUS_EFFECT_DEFS[effectId]?.name ?? effectId);
      lost.push({ label: name, detail: 'lost' });
    }
  }

  // Weapon skill lost (equipped had a weaponSkill, candidate doesn't or has a different one)
  const candWsName = def.weaponSkill?.name ?? null;
  for (const wsName of eqWeaponSkills) {
    if (wsName !== candWsName) {
      lost.push({ label: `⚔ ${wsName}`, detail: 'replaced' });
    }
  }

  const hoveredRatings = {
    core: {},
    statBonuses: {},
    skillBonuses: {},
    elementalResistances: {},
    elementalDamage: {},
    familyBonus: {},
    skillDurationBonusMs: null,
    trapDisarmBonus: null,
  };
  const equippedRatings = {
    core: {},
    statBonuses: {},
    skillBonuses: {},
    elementalResistances: {},
    elementalDamage: {},
    familyBonus: {},
    skillDurationBonusMs: null,
    trapDisarmBonus: null,
  };

  for (const [k, info] of Object.entries(core)) {
    hoveredRatings.core[k] = info.better ? 'better' : 'worse';
    equippedRatings.core[k] = info.better ? 'worse' : 'better';
  }

  for (const stat of allStats) {
    const delta = _roundClean((candStatBonuses[stat] ?? 0) - (eqStatBonuses[stat] ?? 0));
    if (delta !== 0) {
      hoveredRatings.statBonuses[stat] = delta > 0 ? 'better' : 'worse';
      equippedRatings.statBonuses[stat] = delta > 0 ? 'worse' : 'better';
    }
  }
  for (const key of allSkillKeys) {
    const delta = _roundClean((candSkillBonuses[key] ?? 0) - (eqSkillBonuses[key] ?? 0));
    if (delta !== 0) {
      hoveredRatings.skillBonuses[key] = delta > 0 ? 'better' : 'worse';
      equippedRatings.skillBonuses[key] = delta > 0 ? 'worse' : 'better';
    }
  }
  for (const elem of allElemRes) {
    const delta = Math.round((candElemRes[elem] ?? 0) - (eqElemRes[elem] ?? 0));
    if (delta !== 0) {
      hoveredRatings.elementalResistances[elem] = delta > 0 ? 'better' : 'worse';
      equippedRatings.elementalResistances[elem] = delta > 0 ? 'worse' : 'better';
    }
  }
  for (const key of allElemDmg) {
    const delta = _roundClean((candElemDmg[key] ?? 0) - (eqElemDmg[key] ?? 0));
    if (delta !== 0) {
      hoveredRatings.elementalDamage[key] = delta > 0 ? 'better' : 'worse';
      equippedRatings.elementalDamage[key] = delta > 0 ? 'worse' : 'better';
    }
  }
  for (const fam of allFamilies) {
    const delta = _roundClean((candFamilyBonus[fam] ?? 0) - (eqFamilyBonus[fam] ?? 0));
    if (delta !== 0) {
      hoveredRatings.familyBonus[fam] = delta > 0 ? 'better' : 'worse';
      equippedRatings.familyBonus[fam] = delta > 0 ? 'worse' : 'better';
    }
  }
  if (skillDurationBonusMs !== 0) {
    hoveredRatings.skillDurationBonusMs = skillDurationBonusMs > 0 ? 'better' : 'worse';
    equippedRatings.skillDurationBonusMs = skillDurationBonusMs > 0 ? 'worse' : 'better';
  }
  if (trapDisarmBonus !== 0) {
    hoveredRatings.trapDisarmBonus = trapDisarmBonus > 0 ? 'better' : 'worse';
    equippedRatings.trapDisarmBonus = trapDisarmBonus > 0 ? 'worse' : 'better';
  }

  return {
    core,
    statBonuses,
    skillBonuses,
    elementalResistances,
    elementalDamage,
    familyBonus,
    skillDurationBonusMs,
    trapDisarmBonus,
    hoveredRatings,
    equippedRatings,
    lost,
  };
}

/**
 * Compute structured stat deltas and lost/gained bonuses when comparing
 * `hoveredItem` against what `member` currently has equipped.
 *
 * @param {Object} member
 * @param {Object} hoveredItem
 * @param {Object} [options]
 * @param {number} [options.staminaDrainScale=1]  Party stamina drain multiplier
 */
export function computeItemComparison(member, hoveredItem, options = {}) {
  const target = getComparisonTarget(member, hoveredItem);
  if (!target) return null;

  const def = getItemDef(hoveredItem.name);
  if (!def) return null;

  const staminaScale = options.staminaDrainScale ?? 1;
  const { targetLabel, targetSlots, equippedItems, equippedSlotLabels = [], isDualWield = false } = target;
  const equippedDefs = equippedItems.map((it) => ({ item: it, def: getItemDef(it.name) })).filter((e) => e.def);

  const isEmptySlot = equippedDefs.length === 0;
  const isIdenticalItem =
    equippedDefs.length > 0 &&
    equippedDefs.every((e) => e.item.name === hoveredItem.name && !!e.item.hq === !!hoveredItem.hq);

  const canEquipByJob = canUseItemByJob(member, def);
  const equippedNames = equippedDefs.map((e) => _formatDisplayName(e.item));

  // Simulate post-equip equipment map for set-bonus diffing
  const beforeSets = _computeActiveSets(member.equipment);
  const simulatedEq = { ...(member.equipment || {}) };
  if ((def.slot ?? hoveredItem.slot) === 'bothHands') {
    for (const s of targetSlots) simulatedEq[s] = null;
    simulatedEq.leftHand = hoveredItem;
    simulatedEq.rightHand = hoveredItem;
  } else if (isDualWield) {
    simulatedEq.rightHand = hoveredItem;
  } else {
    for (const s of targetSlots) simulatedEq[s] = null;
    simulatedEq[targetSlots[0]] = hoveredItem;
  }
  const afterSets = _computeActiveSets(simulatedEq);
  const setsGained = [...afterSets]
    .filter((id) => !beforeSets.has(id))
    .map((id) => SETS_DATA[id]?.name ?? id);
  const setsLost = [...beforeSets]
    .filter((id) => !afterSets.has(id))
    .map((id) => SETS_DATA[id]?.name ?? id);

  if (isEmptySlot || isIdenticalItem) {
    const emptyRatings = {
      core: {},
      statBonuses: {},
      skillBonuses: {},
      elementalResistances: {},
      elementalDamage: {},
      familyBonus: {},
      skillDurationBonusMs: null,
      trapDisarmBonus: null,
    };
    return {
      targetLabel,
      equippedItems,
      equippedSlotLabels,
      equippedNames,
      isDualWield,
      isEmptySlot,
      isIdenticalItem,
      canEquipByJob,
      core: {},
      statBonuses: {},
      skillBonuses: {},
      elementalResistances: {},
      elementalDamage: {},
      familyBonus: {},
      skillDurationBonusMs: 0,
      trapDisarmBonus: 0,
      hoveredRatings: emptyRatings,
      equippedRatings: emptyRatings,
      equippedRatingsList: [],
      lost: [],
      setChanges: { gained: setsGained, lost: setsLost },
    };
  }

  if (isDualWield && equippedDefs.length > 1) {
    const perItem = equippedDefs.map((ed) =>
      _compareAgainstEquippedDefs(hoveredItem, def, [ed], staminaScale)
    );
    const primary = perItem[0];
    return {
      targetLabel,
      equippedItems,
      equippedSlotLabels,
      equippedNames,
      isDualWield: true,
      isEmptySlot,
      isIdenticalItem,
      canEquipByJob,
      core: primary.core,
      statBonuses: primary.statBonuses,
      skillBonuses: primary.skillBonuses,
      elementalResistances: primary.elementalResistances,
      elementalDamage: primary.elementalDamage,
      familyBonus: primary.familyBonus,
      skillDurationBonusMs: primary.skillDurationBonusMs,
      trapDisarmBonus: primary.trapDisarmBonus,
      hoveredRatings: _mergeHoveredRatings(perItem.map((p) => p.hoveredRatings)),
      equippedRatings: primary.equippedRatings,
      equippedRatingsList: perItem.map((p) => p.equippedRatings),
      lost: primary.lost,
      setChanges: { gained: setsGained, lost: setsLost },
    };
  }

  const res = _compareAgainstEquippedDefs(hoveredItem, def, equippedDefs, staminaScale);
  return {
    targetLabel,
    equippedItems,
    equippedSlotLabels,
    equippedNames,
    isDualWield: false,
    isEmptySlot,
    isIdenticalItem,
    canEquipByJob,
    ...res,
    equippedRatingsList: equippedDefs.map(() => res.equippedRatings),
    setChanges: { gained: setsGained, lost: setsLost },
  };
}
