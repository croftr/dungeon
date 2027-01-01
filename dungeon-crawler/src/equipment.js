import { party, refreshPartyCards, lastAttackTimes, setHp, setMp, setSp, drawPortrait, applyStatusEffect, addGold, getActionDelayMultiplier, getPartyStaminaDrainScale, hasEffectFlag, breakPartyUnseen, showMemberHeal, showMemberSpHeal, showMemberSpellPopup, flashPortraitSpellCast, getEffectiveStats, getEffectiveElementalResistances } from './party.js';
import { ELEMENTS, ELEMENT_IDS, getPrimaryAttackElement } from './elements.js';
import { showInlineHelp } from './help.js';
import { getItemDef, canUseItemByJob, normalizeJob, isJewelry } from './items.js';
import { getWeaponSkillTheme, formatWeaponSkillEffects, resolveWeaponSkillVfxId, getWeaponSkillColorHex } from './weapon-skill-meta.js';
import { showWeaponSkillCallout } from './dramatic-banner.js';
import { getHqDefenceBonus, getHqWeaponDamageBonus, scaleHqPotionEffect, getHqEffectBonus, hqDisplayName } from './crafting.js';
import { computeItemComparison } from './item-compare.js';
import { SPELLS } from './spells.js';
import { STATUS_EFFECT_DEFS } from './status-effects.js';
import { ACTIONS } from './items.js';
import POTIONS from './data/items/potions.json';
import FORGE from './data/forge.json';
import WEAPONS from './data/items/weapons.json';
import SKILLS_DATA from './data/skills.json';
import TRAPS_DATA from './data/traps.json';
import { asset } from './assets.js';
import { playAction } from './actions.js';
import { attackMonster, monsters, getInRangeMonster, setHuntersEyeTarget, getHuntersEyeTargetId, applyMonsterStatusEffect, tryHitFrozenMonsterInFront, isCritterUnlocked } from './monster.js';
import { showMessage } from './minimap.js';
import RECRUITS_DATA from './data/recruits.json';
import SETS_DATA from './data/sets.json';
import SPELL_TYPE_ICONS from './data/spell-type-icons.json';
import { isInFrontOfPlayer, getForwardCorridorDistance, player, facingDir } from './player.js';
import { isAlchemyModalOpen, addItemToAlchemy, placeTrap, trySmashPropInFront } from './objects.js';
import { canMelee, resolveSkillMagnitude, resolveSpellMagnitude, calcOnHitChance, calcControlSpellLandChance, CRIT_CHANCE, CRIT_MULTIPLIER, getDexCritChanceBonus, getSpellCritChanceBonus, getPlayerDodgeChance } from './combat-rules.js';
import { showStanceMenu, getAvailableStances, getEligibleStances, getSpellCooldownMultiplier, getStanceCureHealBonus, hasStanceDoubleAttack, getStanceDef, setStance, getCritChanceBonus } from './stance.js';
import { playStanceVideo, RECRUITS } from './recruits.js';
import { playCritSound, playSkillSound, playItemSound, playLevelUpConfirmSound, playInventorySortSound, playActionSound, playSoundByUrl, playRelicSound, playWeaponSkillSound, playSpellTargetReadySound, playSpellTargetHoverSound, playSpellTargetCancelSound } from './audio.js';
import { addLogEntry } from './battle-log.js';
import { skillsState } from './skills-state.js';
import { getNextLevelXP, getCurrentLevelThreshold, hydrateSkill } from './leveling.js';
import { getSkillTree, applyNodeBenefit, renderSkillTree, findEmptyActionSlot } from './skill-tree.js';
import {
  triggerSanctuaryEffect,
  triggerHolyRadianceEffect,
  triggerHuntersEyeEffect,
  triggerEntangleEffect,
  triggerSunderArmorEffect,
  triggerBerserkEffect,
  triggerCombustEffect,
  triggerWarcryEffect,
  triggerArcaneLanternEffect,
  triggerRunicScholarEffect,
  triggerManaTapEffect,
  triggerFireballEffect,
  triggerFrostboltEffect,
  triggerWaterboltEffect,
  triggerLightningboltEffect,
  triggerLightningStrikeEffect,
  triggerHolyStrikeEffect,
  triggerWaterStrikeEffect,
  triggerFireStrikeEffect,
  triggerPoisonStrikeEffect,
  triggerBloodDrainEffect,
  triggerPhysicalBurstEffect,
  triggerRootsSnareEffect,
  triggerHolyboltEffect,
  triggerDarkboltEffect,
  triggerRegenerationEffect,
  triggerCurePoisonEffect,
  triggerWhirlwindEffect,
  triggerWarDanceEffect,
  triggerTrueShotEffect,
  triggerDoubleAttackEffect,
  triggerRampartEffect,
  triggerDefaultSpellEffect,
  triggerDefaultSkillEffect,
  triggerSleepEffect,
  triggerBanishmentEffect,
  triggerIncinerateEffect,
  triggerArrowShotEffect,
} from './quarks-intro.js';

// Maximum corridor distance (in grid cells) for magical bolt projectiles.
// Bolts travel down corridors until they strike a monster or a wall.
const BOLT_MAX_RANGE = 20;
const MAGICAL_BOLT_ATTACK_TYPES = new Set([
  ACTIONS.FIREBALL,
  ACTIONS.FROSTBOLT,
  ACTIONS.WATERBOLT,
  ACTIONS.LIGHTNINGBOLT,
  ACTIONS.HOLYBOLT,
  ACTIONS.DARKBOLT,
  ACTIONS.BANISHMENT,
]);

function _boltTravelParams(target) {
  if (target) {
    const dist = Math.abs(target.gridRow - player.gridRow) + Math.abs(target.gridCol - player.gridCol);
    return { dist, hitType: 'monster' };
  }
  return { dist: getForwardCorridorDistance(BOLT_MAX_RANGE), hitType: 'wall' };
}

function _dispatchShootVFX(target, def, ammoDef, memberIndex, elementId = null) {
  const dist = target
    ? Math.abs(target.gridRow - player.gridRow) + Math.abs(target.gridCol - player.gridCol)
    : getForwardCorridorDistance(12);
  const ammoType = ammoDef?.ammoType ?? (def?.weaponType === 'crossbow' ? 'bolt' : 'arrow');
  triggerArrowShotEffect(dist, {
    hitType: target ? 'monster' : 'wall',
    ammoType,
    ammoName: ammoDef?.name ?? '',
    elementId,
    damageType: ammoDef?.damageType ?? null,
    memberIndex,
  });
}

// Maps spell attackType → VFX + sound. Add new entries here as spells grow.
function _dispatchSpellVFX(attackType, target = null) {
  switch (attackType) {
    case 'fireball': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerFireballEffect(dist, { hitType });
      // fireball audio already handled by playActionSound inside playAction
      break;
    }
    case 'frostbolt': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerFrostboltEffect(dist, { hitType });
      // frostbolt audio handled by playActionSound inside playAction
      break;
    }
    case 'waterbolt': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerWaterboltEffect(dist, { hitType });
      break;
    }
    case 'lightningbolt': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerLightningboltEffect(dist, { hitType });
      break;
    }
    case 'holybolt': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerHolyboltEffect(dist, { hitType });
      break;
    }
    case 'darkbolt': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerDarkboltEffect(dist, { hitType });
      break;
    }
    case 'banishment': {
      const { dist, hitType } = _boltTravelParams(target);
      triggerBanishmentEffect(dist, { hitType });
      // audio already handled
      break;
    }
    case 'incinerate':
      triggerIncinerateEffect();
      break;
    case 'regenerate':
      playSkillSound('cure');
      triggerRegenerationEffect();
      break;
    case 'cure-poison':
    case 'resist-poison':
    case 'resist-fear':
    case 'shell':
    case 'resist-fire':
    case 'resist-ice':
    case 'resist-lightning':
    case 'resist-water':
      playSkillSound('cure');
      triggerCurePoisonEffect();
      break;
    case 'heal':
      playSkillSound('heal');
      triggerHolyRadianceEffect();
      break;
    case 'sleep':
      playSkillSound('sleep');
      triggerSleepEffect();
      break;
    default:
      playSkillSound('magic');
      triggerDefaultSpellEffect();
      break;
  }
}

// Maps a weaponSkill.vfx id (or archetype fallback) → the 3D particle effect
// played on the hit. Add new entries here as new weapon skills are introduced.
function _dispatchWeaponSkillVFX(vfxId, target = null, itemDef = null) {
  const resolved = vfxId ?? resolveWeaponSkillVfxId(itemDef);
  if (!resolved) return;
  const dist = target
    ? Math.abs(target.gridRow - player.gridRow) + Math.abs(target.gridCol - player.gridCol)
    : 1;
  switch (resolved) {
    case 'lightning-strike':
      triggerLightningStrikeEffect(dist);
      break;
    case 'holy-strike':
      triggerHolyStrikeEffect(dist);
      break;
    case 'water-strike':
      triggerWaterStrikeEffect(dist);
      break;
    case 'ice-strike':
      triggerFrostboltEffect(dist);
      break;
    case 'dark-strike':
      triggerDarkboltEffect(dist);
      break;
    case 'fire-line':
      triggerIncinerateEffect();
      break;
    case 'fire-strike':
      triggerFireStrikeEffect(dist);
      break;
    case 'poison-strike':
      triggerPoisonStrikeEffect(dist);
      break;
    case 'blood-drain':
      triggerBloodDrainEffect(dist);
      break;
    case 'physical-burst':
      triggerPhysicalBurstEffect(dist);
      break;
    case 'roots-snare':
      triggerRootsSnareEffect(dist);
      break;
    default:
      break;
  }
}

// ─────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────

// Derived max stat formulas — single source of truth
// HP scales with vitality, MP with intelligence, SP with resilience.
const HP_PER_VIT = 8;
const MP_PER_INT = 4;
const SP_PER_RES = 10;

/**
 * Calculate hpMax, mpMax, spMax from a stats object.
 * Items that boost vitality/intelligence/resilience automatically cascade here.
 */
export function calcDerivedMaxStats(stats) {
  return {
    hpMax: (stats.vitality ?? 0) * HP_PER_VIT,
    mpMax: (stats.intelligence ?? 0) * MP_PER_INT,
    spMax: (stats.resilience ?? 0) * SP_PER_RES,
  };
}

const SLOT_KEYS = [
  'head', 'cloak', 'neck', 'chest',
  'leftHand', 'rightHand',
  'belt', 'hands',
  'ring1', 'ring2',
  'legs', 'feet', 'ammo', 'relic', 'skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6',
];

// Item types that can be placed in quick-use slots.
// Add new type strings here when new quickslottable item categories are introduced.
const QUICKSLOT_TYPES = ['potion'];

const INVENTORY_SIZE = 40; // 4 cols × 10 rows (visible ~5 rows; scrolls beyond)

// ─────────────────────────────────────────────
//  STACKING HELPERS (data-driven via item def stackCount)
// ─────────────────────────────────────────────
function getStackMax(nameOrDef) {
  const def = typeof nameOrDef === 'string' ? getItemDef(nameOrDef) : nameOrDef;
  const n = def?.stackCount;
  return (typeof n === 'number' && n > 1) ? n : 1;
}
function isStackable(nameOrDef) { return getStackMax(nameOrDef) > 1; }
function itemCount(item) { return item ? (item.count ?? 1) : 0; }

/** Decrement `qty` from inventory slot; nulls the slot when it hits 0. Returns actually-consumed count. */
export function consumeItemAt(m, invIndex, qty = 1) {
  const item = m?.inventory?.[invIndex];
  if (!item || qty <= 0) return 0;
  const have = itemCount(item);
  const take = Math.min(have, qty);
  if (have <= take) {
    m.inventory[invIndex] = null;
  } else {
    item.count = have - take;
  }
  return take;
}

/** Remove up to `qty` of `itemName` from party member m; splits across stacks. Returns count removed. */
export function removeItemsByName(m, itemName, qty = 1) {
  if (!m?.inventory) return 0;
  let removed = 0;
  for (let i = 0; i < m.inventory.length && removed < qty; i++) {
    const it = m.inventory[i];
    if (it && it.name === itemName) {
      removed += consumeItemAt(m, i, qty - removed);
    }
  }
  return removed;
}

// Human-readable slot labels for the detail panel
const SLOT_LABELS = {
  head: 'Head',
  cloak: 'Cloak',
  neck: 'Neck',
  chest: 'Chest',
  hand: 'Hand',
  leftHand: 'Left Hand',
  rightHand: 'Right Hand',
  bothHands: 'Both Hands',
  belt: 'Belt',
  hands: 'Gauntlets',
  ring1: 'Ring',
  ring2: 'Ring',
  legs: 'Legs',
  feet: 'Feet',
  ammo: 'Ammunition',
  skill: 'Skill',
};

// ─────────────────────────────────────────────
//  STATE
// ─────────────────────────────────────────────
let activeCharIndex = null;
let activeCharDevIndex = null;
let _activeEquipTab = 'inventory';
let _equipTabsWired = false;
// Track last-rendered skill tree / stances state so we don't rebuild the DOM
// every frame (refreshEquipmentModal fires from updateParty on every game tick).
// Without this, click handlers attach to elements that get destroyed before
// pointerup fires, making the tab feel completely unclickable.
let _lastRenderedTreeKey = null;
let _lastRenderedStancesKey = null;
let _ctxInvIndex = null;   // inventory slot most recently right-clicked
let _skillSwMenuCtx = null; // { memberIndex, mode: 'skill'|'spell' } when skill-switch menu is open

// ─────────────────────────────────────────────
//  DATA SETUP  — extends party member objects
// ─────────────────────────────────────────────

// Builds a human-readable summary of a set's bonus payload (statBonuses,
// elementalResistances, etc.) used in battle log entries, toast messages and
// the status-effect tooltip. Resistances are rendered as percentages.
export function formatSetBonusText(setDef) {
  if (!setDef?.bonus) return '';
  const parts = [];
  const b = setDef.bonus;
  if (b.statBonuses) {
    Object.entries(b.statBonuses).forEach(([stat, val]) => {
      const sign = val >= 0 ? '+' : '';
      parts.push(`${sign}${val} ${stat}`);
    });
  }
  if (b.elementalResistances) {
    const entries = Object.entries(b.elementalResistances);
    if (entries.length > 0) {
      const allEqual = entries.every(([, v]) => v === entries[0][1]);
      if (allEqual && entries.length >= 4) {
        parts.push(`+${Math.round(entries[0][1])}% all elemental resist`);
      } else {
        entries.forEach(([elem, val]) => {
          const sign = val >= 0 ? '+' : '';
          parts.push(`${sign}${Math.round(val)}% ${elem} resist`);
        });
      }
    }
  }
  if (b.skillBonuses) {
    Object.entries(b.skillBonuses).forEach(([key, val]) => {
      if (key === 'shieldBlock') {
        const sign = val >= 0 ? '+' : '';
        parts.push(`shieldBlock ${sign}${val}`);
      } else if (key === 'critChanceBonus') {
        const sign = val >= 0 ? '+' : '';
        parts.push(`critChanceBonus ${sign}${Math.round(val * 100)}%`);
      } else {
        const sign = val >= 0 ? '+' : '';
        parts.push(`${sign}${val} ${key}`);
      }
    });
  }
  return parts.join(', ');
}

export function updateEffectiveStats(m) {
  if (!m.baseStats) {
    if (!m.stats) return; // safeguard
    m.baseStats = { ...m.stats };
  }
  const newStats = { ...m.baseStats };

  // Apply level-up stat bonuses before equipment
  if (m.statBonuses) {
    for (const [stat, bonus] of Object.entries(m.statBonuses)) {
      if (newStats[stat] !== undefined) newStats[stat] += bonus;
    }
  }

  // skillBonuses accumulates flat additions to formula-resolved skill magnitudes.
  // Keys: "all" (every skill), or a skill type string e.g. "healing", "buff", "debuff".
  const newSkillBonuses = {};
  const newStatusResistances = {};
  const newElementalResistances = {};
  let newSkillDurationBonusMs = 0;
  let directHpBonus = 0, directMpBonus = 0, directSpBonus = 0;
  const countedItems = new Set();

  // Innate elemental resistances from recruits.json (data-driven per character —
  // edit the value there and it applies on next aggregation, no save migration).
  // Looked up by name; missing recruits or missing field → no contribution.
  const recruitData = RECRUITS_DATA.find(r => r.name === m.name);
  if (recruitData?.baseElementalResistances) {
    Object.entries(recruitData.baseElementalResistances).forEach(([elem, val]) => {
      newElementalResistances[elem] = (newElementalResistances[elem] ?? 0) + val;
    });
  }

  // Permanent skill-node grants (persisted on the member). Folded in alongside
  // equipment so they appear in the inventory display and survive save/load.
  if (m.elementalResistanceBonuses) {
    Object.entries(m.elementalResistanceBonuses).forEach(([elem, val]) => {
      newElementalResistances[elem] = (newElementalResistances[elem] ?? 0) + val;
    });
  }

  Object.values(m.equipment || {}).forEach(item => {
    if (item && !countedItems.has(item)) {
      countedItems.add(item);
      const def = getItemDef(item.name);
      if (!def) return;

      // Preferred: structured statBonuses object  { vitality: 1, intelligence: 2, … }
      // This is the general-purpose data-driven approach — add a statBonuses entry to
      // any item definition and it will be applied automatically when equipped.
      // hp/mp/sp keys directly boost the max pool (bypassing stat scaling).
      if (def.statBonuses) {
        Object.entries(def.statBonuses).forEach(([stat, delta]) => {
          if (stat === 'hp') directHpBonus += delta;
          else if (stat === 'mp') directMpBonus += delta;
          else if (stat === 'sp') directSpBonus += delta;
          else if (newStats[stat] !== undefined) {
            newStats[stat] += delta;
          }
        });
      }

      // skillBonuses: flat additions to formula-resolved skill magnitudes.
      // Add a skillBonuses entry to any item definition to boost skill potency.
      if (def.skillBonuses) {
        Object.entries(def.skillBonuses).forEach(([key, delta]) => {
          newSkillBonuses[key] = (newSkillBonuses[key] ?? 0) + delta;
        });
      }

      // skillDurationBonusMs: adds milliseconds to the active duration of all timed skills.
      if (def.skillDurationBonusMs) {
        newSkillDurationBonusMs += def.skillDurationBonusMs;
      }

      // statusResistances: reduce the chance of specific on-hit effects landing.
      // Values are additive across items, capped at 0.9 (90%) per effect.
      // e.g. { "poison": 0.5 } halves the chance that poison takes hold.
      if (def.statusResistances) {
        Object.entries(def.statusResistances).forEach(([effectId, resistance]) => {
          newStatusResistances[effectId] = Math.min(0.9, (newStatusResistances[effectId] ?? 0) + resistance);
        });
      }

      // elementalResistances: unified -100..+200 scale (see elements.js).
      // Additive across pieces, uncapped. Negatives = vulnerability (take more),
      // values > 100 = absorption (the element heals instead of hurting).
      if (def.elementalResistances) {
        Object.entries(def.elementalResistances).forEach(([elem, resistance]) => {
          newElementalResistances[elem] = (newElementalResistances[elem] ?? 0) + resistance;
        });
      }
    }
  });

  // Set bonuses: when every slot listed by a set definition is filled with a
  // matching `set` item, apply the set's bonus on top of the per-piece bonuses.
  // Set definitions live in src/data/sets.json keyed by set id.
  const prevActiveSets = m._lastActiveSets ?? [];
  m.activeSets = [];
  for (const [setId, setDef] of Object.entries(SETS_DATA)) {
    const slots = setDef.slots || [];
    if (slots.length === 0) continue;
    const allMatch = slots.every(slot => {
      const item = m.equipment?.[slot];
      if (!item) return false;
      const def = getItemDef(item.name);
      return def?.set === setId;
    });
    if (!allMatch) continue;
    m.activeSets.push(setId);
    const bonus = setDef.bonus || {};
    if (bonus.statBonuses) {
      Object.entries(bonus.statBonuses).forEach(([stat, delta]) => {
        if (stat === 'hp') directHpBonus += delta;
        else if (stat === 'mp') directMpBonus += delta;
        else if (stat === 'sp') directSpBonus += delta;
        else if (newStats[stat] !== undefined) newStats[stat] += delta;
      });
    }
    if (bonus.skillBonuses) {
      Object.entries(bonus.skillBonuses).forEach(([key, delta]) => {
        newSkillBonuses[key] = (newSkillBonuses[key] ?? 0) + delta;
      });
    }
    if (bonus.elementalResistances) {
      // Same unified -100..+200 scale as the per-piece path above: additive and
      // uncapped. (Do NOT clamp to 0.9 — that's the statusResistances scale.)
      Object.entries(bonus.elementalResistances).forEach(([elem, resistance]) => {
        newElementalResistances[elem] = (newElementalResistances[elem] ?? 0) + resistance;
      });
    }
    if (bonus.statusResistances) {
      Object.entries(bonus.statusResistances).forEach(([effectId, resistance]) => {
        newStatusResistances[effectId] = Math.min(0.9, (newStatusResistances[effectId] ?? 0) + resistance);
      });
    }
  }

  // Notify on set-bonus transitions. First call (prev was undefined) is a
  // baseline-only sync — no toast/log so save-load doesn't spam events.
  // window._isRestoring suppresses notifications during checkpoint restore.
  if (m._lastActiveSets !== undefined && !window._isRestoring) {
    const gained = m.activeSets.filter(s => !prevActiveSets.includes(s));
    const lost = prevActiveSets.filter(s => !m.activeSets.includes(s));
    gained.forEach(setId => {
      const setDef = SETS_DATA[setId];
      const setName = setDef?.name ?? setId;
      const detail = formatSetBonusText(setDef);
      addLogEntry({
        time: Date.now(),
        type: 'effect',
        actor: m.name,
        description: `gains <b>${setName}</b> set bonus — ${detail}`,
      });
      showMessage(`<span style="color:#f5c84a">★ ${m.name}: ${setName} set complete — ${detail}</span>`, 3500);
      playActionSound('set-bonus');
    });
    lost.forEach(setId => {
      const setDef = SETS_DATA[setId];
      const setName = setDef?.name ?? setId;
      addLogEntry({
        time: Date.now(),
        type: 'effect',
        actor: m.name,
        description: `loses <b>${setName}</b> set bonus`,
      });
    });
  }
  m._lastActiveSets = [...m.activeSets];

  m.stats = newStats;
  m.skillBonuses = newSkillBonuses;
  m.statusResistances = newStatusResistances;
  m.elementalResistances = newElementalResistances;
  m.skillDurationBonusMs = newSkillDurationBonusMs;

  // Recalculate hpMax/mpMax/spMax from the (now equipment-boosted) stats,
  // then add any direct pool bonuses from item statBonuses (hp/mp/sp keys).
  // Also fold in active stat-boost buff modifiers so temporary VIT/RES buffs
  // raise the max HP/SP for their duration (m.stats stays equipment-only).
  const buffNow = performance.now();
  const statsForMaxCalc = { ...newStats };
  (m.activeDebuffs ?? []).forEach(d => {
    if (buffNow >= d.expiresAt) return;
    const mods = d.inlineDef?.statModifiers;
    if (!mods) return;
    for (const [stat, val] of Object.entries(mods)) {
      if (statsForMaxCalc[stat] !== undefined) {
        statsForMaxCalc[stat] = Math.max(0, statsForMaxCalc[stat] + val);
      }
    }
  });
  const derived = calcDerivedMaxStats(statsForMaxCalc);
  m.hpMax = derived.hpMax + directHpBonus;
  m.mpMax = derived.mpMax + directMpBonus;
  m.spMax = derived.spMax + directSpBonus;

  // Initialise current values on first equip; otherwise clamp to new maxes
  if (m.hp === undefined) m.hp = m.hpMax;
  if (m.mp === undefined) m.mp = m.mpMax;
  if (m.sp === undefined) m.sp = m.spMax;
  m.hp = Math.min(m.hp, m.hpMax);
  m.mp = Math.min(m.mp, m.mpMax);
  m.sp = Math.min(m.sp, m.spMax);

}

// Strength × this = max carry weight in kg.
export const STRENGTH_TO_CARRY_KG = 5;
// At/above 100% of max → "heavy" (party speed halved); at/above 200% → "overloaded" (no movement).
export const ENCUMBERED_THRESHOLD = 1.0;
export const OVERLOADED_THRESHOLD = 2.0;

function encumbranceLevelFor(carry, max) {
  if (!max || max <= 0) return 'none';
  if (carry >= max * OVERLOADED_THRESHOLD) return 'overloaded';
  if (carry >= max * ENCUMBERED_THRESHOLD) return 'heavy';
  return 'none';
}

function itemWeightOnce(item, counted) {
  if (!item || counted.has(item)) return 0;
  counted.add(item);
  const def = getItemDef(item.name);
  const w = def?.weight ?? 0;
  const count = item.count ?? 1;
  return w * count;
}

function computeMemberCarryWeight(m) {
  let total = 0;
  // Use a Set to avoid double-counting bothHands weapons mirrored across
  // leftHand + rightHand (same object reference).
  const counted = new Set();
  if (m.equipment) {
    for (const item of Object.values(m.equipment)) total += itemWeightOnce(item, counted);
  }
  if (m.quickslots) {
    for (const item of m.quickslots) total += itemWeightOnce(item, counted);
  }
  if (m.ammoB) total += itemWeightOnce(m.ammoB, counted);
  if (m.inventory) {
    for (const item of m.inventory) total += itemWeightOnce(item, counted);
  }
  return total;
}

export function getMemberCarryWeight(m) {
  if (!m || m.isEmpty) return 0;
  return computeMemberCarryWeight(m);
}

export function getMemberMaxCarry(m) {
  if (!m || m.isEmpty) return 0;
  // Effective strength reflects equipment + level-up bonuses + buffs.
  const str = m.stats?.strength ?? 0;
  return str * STRENGTH_TO_CARRY_KG;
}

export function getMemberEncumbranceLevel(m) {
  if (!m || m.isEmpty) return 'none';
  return encumbranceLevelFor(getMemberCarryWeight(m), getMemberMaxCarry(m));
}

// Worst-case encumbrance across the party drives party-wide movement.
// Dead members still count — their gear keeps weighing the party down until removed.
export function getPartyEncumbranceLevel() {
  let worst = 'none';
  for (const m of party) {
    if (!m || m.isEmpty) continue;
    const lvl = getMemberEncumbranceLevel(m);
    if (lvl === 'overloaded') return 'overloaded';
    if (lvl === 'heavy') worst = 'heavy';
  }
  return worst;
}

// Returns ms-per-cell for player movement, or null if movement is blocked.
export function getPartyMoveMs() {
  const lvl = getPartyEncumbranceLevel();
  if (lvl === 'overloaded') return null;
  if (lvl === 'heavy') return 600;
  return 300;
}

export function extendPartyData() {
  party.forEach((m) => {
    if (m.isEmpty) return;
    if (m.isDead === undefined) m.isDead = false;

    if (!m.baseStats && m.stats) {
      m.baseStats = { ...m.stats };
    }

    // Initialize leveling fields if missing
    if (m.level === undefined) m.level = 0;
    if (m.xp === undefined) m.xp = 0;
    if (!m.statBonuses) m.statBonuses = { strength: 0, dexterity: 0, vitality: 0, intelligence: 0, resilience: 0 };
    if (m.pendingLevelUp === undefined) m.pendingLevelUp = false;
    if (!m.quickslots) m.quickslots = [null, null, null];
    else while (m.quickslots.length < 3) m.quickslots.push(null);
    // Migrate away from old loadoutB system — only ammoB remains
    if (m.loadoutB) delete m.loadoutB;
    if (m.ammoB === undefined) m.ammoB = null;
    // Skill tree fields
    if (!m.acquiredNodes) m.acquiredNodes = ['start'];
    if (m.pendingNodeChoice === undefined) m.pendingNodeChoice = null;
    if (m.pendingNodePicks === undefined) m.pendingNodePicks = 0;
    if (!m.skillTreeId) {
      const r = RECRUITS_DATA.find(x => x.name === m.name);
      if (r?.skillTree) m.skillTreeId = r.skillTree;
    }
    if (!m.trapConfig) m.trapConfig = { element: "none", type: "trap1", progression: 0, schemeV2: true };
    if (!m.trapConfig.type) m.trapConfig.type = "trap1";
    if (m.trapConfig.progression == null) m.trapConfig.progression = 0;
    if (!m.trapConfig.schemeV2) {
      // One-time reset: old in-dev progression values (1..7 with implicit unlocks)
      // are incompatible with the new 9-level scheme that prepends two unlock nodes.
      m.trapConfig.progression = 0;
      m.trapConfig.type = "trap1";
      m.trapConfig.element = "none";
      m.trapConfig.schemeV2 = true;
    }

    if (!m.actionSlotTypes) m.actionSlotTypes = {};
    for (const sk of ['skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6']) {
      if (!m.actionSlotTypes[sk]) m.actionSlotTypes[sk] = 'any';
    }

    if (m.equipment) {
      if (m.equipment.skill2 === undefined) m.equipment.skill2 = null;
      if (m.equipment.skill3 === undefined) m.equipment.skill3 = null;
      if (m.equipment.skill4 === undefined) m.equipment.skill4 = null;
      if (m.equipment.skill5 === undefined) m.equipment.skill5 = null;
      if (m.equipment.skill6 === undefined) m.equipment.skill6 = null;
      if (m.equipment.relic === undefined) m.equipment.relic = null;
      // Migrate old quickslots[0..2] → skill4/5/6 (one-time migration)
      if (m.quickslots) {
        if (!m.equipment.skill4 && m.quickslots[0]) { m.equipment.skill4 = m.quickslots[0]; m.quickslots[0] = null; }
        if (!m.equipment.skill5 && m.quickslots[1]) { m.equipment.skill5 = m.quickslots[1]; m.quickslots[1] = null; }
        if (!m.equipment.skill6 && m.quickslots[2]) { m.equipment.skill6 = m.quickslots[2]; m.quickslots[2] = null; }
      }
      updateEffectiveStats(m);
      return; // Already initialized
    }

    // All slots empty by default
    m.equipment = Object.fromEntries(SLOT_KEYS.map((k) => [k, null]));
    // Seed left/right hand from party card data (skip '—' placeholder)
    // For bothHands items, fill both slots with the same item object reference

    // Update legacy starting items to new names if needed
    if (m.leftHand === 'Shield') m.leftHand = 'Bronze Shield';
    if (m.leftHand === 'Bow') m.leftHand = 'Short Bow';
    if (m.leftHand === 'Staff') m.leftHand = 'Oak Staff';
    if (m.rightHand === 'Shield') m.rightHand = 'Bronze Shield';
    if (m.rightHand === 'Bow') m.rightHand = 'Short Bow';
    if (m.rightHand === 'Staff') m.rightHand = 'Oak Staff';

    if (m.leftHand && m.leftHand !== '—') {
      const def = getItemDef(m.leftHand);
      const slot = def?.slot ?? 'hand';
      if (slot === 'bothHands') {
        const item = { name: m.leftHand, slot: 'bothHands' };
        m.equipment.leftHand = item;
        m.equipment.rightHand = item;
      } else {
        m.equipment.leftHand = { name: m.leftHand, slot: slot };
      }
    }
    if (m.rightHand && m.rightHand !== '—') {
      const def = getItemDef(m.rightHand);
      const slot = def?.slot ?? 'hand';
      // Only seed rightHand if not already filled by a bothHands item
      if (slot === 'bothHands') {
        if (!m.equipment.leftHand) {
          const item = { name: m.rightHand, slot: 'bothHands' };
          m.equipment.leftHand = item;
          m.equipment.rightHand = item;
        }
      } else {
        m.equipment.rightHand = { name: m.rightHand, slot: slot };
      }
    }

    // Auto-equip first learned skill if available (no startingSkill at level 0)
    if (m.skills && m.skills.length > 0) {
      const firstActive = m.skills.find(s => {
        const def = SKILLS_DATA[s.name];
        return def && !def.isPassive;
      });
      if (firstActive) {
        m.equipment.skill = { name: firstActive.name, slot: 'skill', icon: firstActive.icon ?? null };
      }
    }

    if (m.ammo) {
      m.equipment.ammo = { name: m.ammo, slot: 'ammo' };
    }

    m.spells = m.spells || [];
    // Move any items from 'skills' that are actually in 'SPELLS' into the 'spells' array
    if (m.skills) {
      for (let i = m.skills.length - 1; i >= 0; i--) {
        const s = m.skills[i];
        if (SPELLS.some(sp => sp.name === s.name)) {
          m.spells.push(m.skills.splice(i, 1)[0]);
        }
      }
    }

    // Hydrate spells with full definitions from SPELLS
    m.spells = m.spells.map(spellObj => {
      const spellDef = SPELLS.find(s => s.name === spellObj.name);
      if (spellDef) {
        return {
          ...spellObj,
          icon: spellDef.icon,
          type: spellDef.type,
          description: spellDef.description
        };
      }
      return spellObj;
    });

    // Spellbook is now in the ammo slot; spells go directly into hand slots.

    // 20-slot inventory, all empty (or with starting items).
    // Entries in startingInventory can be plain strings ("Healing Potion") or
    // objects ({ name: "Healing Potion", hq: true }) — the object form seeds
    // the HQ variant (gold star badge, stat/restore bonus, no stacking).
    m.inventory = Array(INVENTORY_SIZE).fill(null);
    if (m.startingInventory) {
      const itemsToSeed = [...m.startingInventory];
      // Clear it before seeding so we don't re-seed if equipment modal is opened/closed
      delete m.startingInventory;
      itemsToSeed.forEach((entry) => {
        if (typeof entry === 'string') {
          addItemToInventory(party.indexOf(m), entry);
        } else if (entry && entry.name) {
          addItemToInventory(party.indexOf(m), entry.name, entry.quantity ?? 1, { hq: !!entry.hq });
        }
      });
    }
    if (m.startingActionSlots) {
      const actionSlotItems = [...m.startingActionSlots];
      delete m.startingActionSlots;
      const slotKeys = ['skill4', 'skill5', 'skill6'];
      actionSlotItems.forEach((itemName, i) => {
        if (!itemName || i >= slotKeys.length) return;
        const invIdx = m.inventory.findIndex(inv => inv && inv.name === itemName);
        if (invIdx !== -1) {
          m.equipment[slotKeys[i]] = m.inventory[invIdx];
          m.inventory[invIdx] = null;
        }
      });
    }
    updateEffectiveStats(m);
  });
}

// ─────────────────────────────────────────────
//  RENDER
// ─────────────────────────────────────────────
export function renderItemIcon(item, containerEl, opts = {}) {
  if (!item) {
    containerEl.innerHTML = '';
    return;
  }
  const def = getItemDef(item.name);
  // Prefer the item definition icon, then fall back to an icon stored directly
  // on the item object (used by skills such as Hunter's Eye).
  const iconSrc = def?.icon || item.icon || null;
  if (iconSrc) {
    containerEl.innerHTML = `<img src="${asset(iconSrc)}" draggable="false" style="width: 100%; height: 100%; object-fit: contain; pointer-events: none;" />`;
  } else {
    containerEl.innerHTML = `<span>${item.name}</span>`;
  }
  if (opts.showCount !== false) {
    const count = itemCount(item);
    if (count > 1) {
      const badge = document.createElement('div');
      badge.className = 'inv-count-badge';
      badge.textContent = count;
      containerEl.appendChild(badge);
    }
  }
  if (item.hq) {
    const hqBadge = document.createElement('div');
    hqBadge.className = 'hq-badge';
    hqBadge.textContent = '★';
    containerEl.appendChild(hqBadge);
  }
  if (opts.showWeaponSkillBadge !== false && def?.weaponSkill) {
    const theme = getWeaponSkillTheme(def);
    if (theme) {
      const wsBadge = document.createElement('div');
      wsBadge.className = 'wskill-item-badge';
      wsBadge.style.setProperty('--ws-color', theme.color);
      wsBadge.style.setProperty('--ws-rgb', theme.rgb);
      wsBadge.title = `Weapon Skill: ${def.weaponSkill.name}`;
      wsBadge.innerHTML = theme.svg;
      containerEl.appendChild(wsBadge);
    }
  }
}

function renderModal(memberIndex) {
  const m = party[memberIndex];

  // Header name + level/XP
  document.getElementById('equip-char-name').textContent = m.name;
  const levelEl = document.getElementById('equip-char-level');
  if (levelEl) {
    const nextXP = getNextLevelXP(m);
    const currXPThreshold = getCurrentLevelThreshold(m);
    if (nextXP !== null) {
      const currentProgress = (m.xp ?? 0) - currXPThreshold;
      const neededForNext = nextXP - currXPThreshold;
      levelEl.textContent = `Lv.${m.level ?? 0}  ·  ${currentProgress} / ${neededForNext} XP`;
    } else {
      levelEl.textContent = `Lv.${m.level ?? 0}  ·  MAX`;
    }
  }

  // ── Dead banner ──
  const modal = document.getElementById('equip-modal');
  let deadBanner = document.getElementById('equip-dead-banner');
  if (m.isDead) {
    if (!deadBanner) {
      deadBanner = document.createElement('div');
      deadBanner.id = 'equip-dead-banner';
      deadBanner.textContent = '☠ Fallen — Revive this character to manage their equipment';
      modal.insertBefore(deadBanner, modal.firstChild);
    }
    modal.classList.add('equip-modal--dead');
  } else {
    if (deadBanner) deadBanner.remove();
    modal.classList.remove('equip-modal--dead');
  }

  // ── Skill Tree tab label — pulsing ember glow + bouncing arrow when level-up pending ──
  const stTabBtn = document.getElementById('equip-tab-skilltree');
  if (stTabBtn) {
    const hasPending = !m.isDead && (m.pendingNodePicks ?? 0) > 0;
    stTabBtn.classList.toggle('equip-tab--levelup', hasPending);
    stTabBtn.innerHTML = hasPending
      ? 'Skill Tree <span class="equip-tab-levelup-badge">⬆</span>'
      : 'Skill Tree';
  }

  // ── Trap Config tab — only visible for members who know Lay Trap ──
  const tcTabBtn = document.getElementById('equip-tab-trapconfig');
  if (tcTabBtn) {
    const showTc = _memberHasLayTrap(m);
    tcTabBtn.style.display = showTc ? '' : 'none';
    if (!showTc && _activeEquipTab === 'trapconfig') {
      _switchEquipTab('inventory');
    }
  }

  // Re-render active non-inventory tab when switching members
  if (_activeEquipTab === 'stats') _renderStatsTab(m, memberIndex);
  else if (_activeEquipTab === 'skilltree') _renderSkillTreeTab(m, memberIndex);
  else if (_activeEquipTab === 'stances') _renderStancesTab(m, memberIndex);
  else if (_activeEquipTab === 'trapconfig') _renderTrapConfigTab(m, memberIndex);

  // ── Job display (top of center column) ──
  const jobEl = document.getElementById('char-job-display');
  if (jobEl) {
    if (m.job) {
      const iconSlug = m.job.toLowerCase().replace(/\s+/g, '-');
      jobEl.innerHTML = `<img class="char-job-icon" src="${asset(`/skills/jobs/${iconSlug}.webp`)}" alt="" onerror="this.style.display='none'"><span class="char-job-name">${m.job}</span>`;
    } else {
      jobEl.innerHTML = '';
    }
  }

  // ── Paperdoll slots ──
  // For bothHands items the same object sits in both leftHand and rightHand.
  // We show the name in full on the primary (leftHand) slot and faded on rightHand.
  const activeSets = new Set(m.activeSets ?? []);
  SLOT_KEYS.forEach((key) => {
    const el = document.getElementById(`pd-${key}`);
    if (!el) return;
    const item = m.equipment[key];
    const isBothHands = item?.slot === 'bothHands';
    const isSecondary = isBothHands && key === 'rightHand';
    el.classList.toggle('occupied', item !== null);
    el.classList.toggle('both-hands-secondary', isSecondary);
    // Gold glow if this equipped item belongs to an active set bonus
    const itemSetId = item ? getItemDef(item.name)?.set : null;
    el.classList.toggle('pd-slot--set-bonus', !!(itemSetId && activeSets.has(itemSetId)));
    const pdItemEl = el.querySelector('.pd-item') || el;
    renderItemIcon(item, pdItemEl);
  });

  // ── Ammo B slot (alternate ammo, swapped via 1-4 keys) ──
  if (m.ammoB === undefined) m.ammoB = null;
  const ammoBEl = document.getElementById('pd-ammoB');
  if (ammoBEl) {
    ammoBEl.classList.toggle('occupied', !!m.ammoB);
    renderItemIcon(m.ammoB, ammoBEl.querySelector('.pd-item') || ammoBEl);
  }

  // ── Slot-count header ──
  const slotCountEl = document.getElementById('inv-slot-count');
  if (slotCountEl) {
    const used = m.inventory.filter(it => it !== null).length;
    slotCountEl.textContent = `${used}/${INVENTORY_SIZE}`;
  }

  // ── Weight readout ──
  const weightEl = document.getElementById('inv-weight');
  if (weightEl) {
    const carry = getMemberCarryWeight(m);
    const max = getMemberMaxCarry(m);
    weightEl.textContent = `${carry.toFixed(1)} / ${max.toFixed(1)} kg`;
    const lvl = getMemberEncumbranceLevel(m);
    weightEl.style.color = lvl === 'overloaded' ? '#ff5050'
      : lvl === 'heavy' ? '#e0c040'
        : '';
  }

  // ── Let grid fill available column height (scroll if it overflows) ──
  const gridEl = document.getElementById('inventory-grid');
  if (gridEl) gridEl.style.maxHeight = '';

  // ── Inventory cells ──
  const cells = document.querySelectorAll('.inv-cell');
  cells.forEach((cell, i) => {
    const item = m.inventory[i];
    cell.classList.toggle('occupied', item !== null);
    renderItemIcon(item, cell);

    // Set up dragging if occupied
    if (item) {
      cell.setAttribute('draggable', 'true');
      cell.ondragstart = (e) => {
        e.dataTransfer.setData('application/json', JSON.stringify({
          fromChar: memberIndex,
          invIndex: i
        }));
        // Optional: show ghost image or styling
        cell.style.opacity = '0.4';
      };
      cell.ondragend = () => {
        cell.style.opacity = '1';
      };
    } else {
      cell.removeAttribute('draggable');
      cell.ondragstart = null;
    }
  });

  // ── Character stats ──
  const effStats = getEffectiveStats(m);
  ['strength', 'dexterity', 'vitality', 'intelligence', 'resilience'].forEach((key) => {
    const el = document.getElementById(`stat-${key}`);
    if (el) {
      const baseVal = m.stats?.[key] ?? 0;
      const effVal = effStats[key] ?? 0;
      el.textContent = effVal;
      el.style.color = (effVal > baseVal) ? '#60c060' : (effVal < baseVal ? '#c06060' : '');
    }
  });

  // ── Total Defence ──
  let totalDef = 0;
  // Use a Set to avoid double-counting bothHands items which are in both slots
  const countedItems = new Set();
  let hasShieldForDef = false;
  Object.values(m.equipment).forEach(item => {
    if (item && !countedItems.has(item)) {
      countedItems.add(item);
      const def = getItemDef(item.name);
      if (def?.defence) {
        totalDef += def.defence;
      }
      if (item.hq) totalDef += getHqDefenceBonus(def);
      if (def?.weaponType === 'shield') hasShieldForDef = true;
    }
  });
  // Shield Master passive: +defenceBonus per instance when a shield is equipped
  if (hasShieldForDef && m.skills?.length) {
    m.skills.forEach(skill => {
      const name = typeof skill === 'string' ? skill : skill.name;
      const skillDef = SKILLS_DATA[name];
      if (skillDef?.isPassive && skillDef.effectType === 'shieldMasterBonus') {
        totalDef += skillDef.defenceBonus ?? 0;
      }
    });
  }
  // Apply Rampart doubling if active for this member
  const rampart = skillsState.rampart;
  if (rampart.active && rampart.actorName === m.name && performance.now() < rampart.expiresAt) {
    totalDef = Math.round(totalDef * (rampart.magnitude || 2));
  }
  const defEl = document.getElementById('stat-total-defence');
  if (defEl) defEl.textContent = totalDef;

  const elemEl = document.getElementById('elemental-resistances');
  if (elemEl) {
    elemEl.innerHTML = '';
    const elemResist = getEffectiveElementalResistances(m);
    ELEMENT_IDS.forEach(id => {
      const def = ELEMENTS[id];
      const value = elemResist[id] ?? 0;
      const pct = Math.round(value);
      const row = document.createElement('div');
      row.className = 'stat-row';
      // Color the value when non-zero so the eye picks up active resistances/vulnerabilities.
      const valueColor = pct > 0 ? def.color : (pct < 0 ? '#e84a1f' : '#5a4a30');
      row.innerHTML = `<span class="stat-name" style="font-size: 0.85em; opacity: 0.85;"><span style="color:${def.color};">${def.symbol}</span> ${def.name}</span><span class="stat-value" style="font-size: 0.85em; color:${valueColor};">${pct}%</span>`;
      elemEl.appendChild(row);
    });
  }

  const resEl = document.getElementById('status-resistances');
  if (resEl) {
    resEl.innerHTML = '';
    const resistances = m.statusResistances || {};
    Object.entries(resistances).forEach(([effectId, value]) => {
      if (value <= 0) return;
      const def = STATUS_EFFECT_DEFS[effectId];
      const name = def?.name ?? effectId;
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML = `<span class="stat-name" style="font-size: 0.85em; opacity: 0.8;">Resist ${name}</span><span class="stat-value" style="font-size: 0.85em;">${Math.round(value * 100)}%</span>`;
      resEl.appendChild(row);
    });
  }

  // ── Stat bars (HP/MP/SP) ──
  const pctHelper = (val, max) => Math.max(0, Math.min(100, (val / max) * 100)).toFixed(1) + '%';

  const hpFill = document.getElementById('equip-bar-hp');
  const mpFill = document.getElementById('equip-bar-mp');
  const spFill = document.getElementById('equip-bar-sp');
  const hpVal = document.getElementById('equip-val-hp');
  const mpVal = document.getElementById('equip-val-mp');
  const spVal = document.getElementById('equip-val-sp');

  if (hpFill) hpFill.style.width = pctHelper(m.hp, m.hpMax);
  if (mpFill) mpFill.style.width = pctHelper(m.mp, m.mpMax);
  if (spFill) spFill.style.width = pctHelper(m.sp ?? 100, m.spMax ?? 100);
  if (hpVal) hpVal.textContent = `${Math.ceil(m.hp)}/${m.hpMax}`;
  if (mpVal) mpVal.textContent = `${Math.ceil(m.mp)}/${m.mpMax}`;
  if (spVal) spVal.textContent = `${Math.ceil(m.sp ?? 100)}/${m.spMax ?? 100}`;


  // Remove the spells container if it exists (from previous turn)
  const spellsContainer = document.getElementById('char-spells-container');
  if (spellsContainer) spellsContainer.remove();

  syncPartyBarActiveState(memberIndex);
}

// Only update the active highlight — called every render frame.
// Full rebuild (buildPartyBar) only happens when the modal first opens.
function syncPartyBarActiveState(activeIndex) {
  const portraits = document.getElementById('equip-party-portraits');
  if (!portraits) return;
  portraits.querySelectorAll('.equip-party-member').forEach(btn => {
    const idx = parseInt(btn.dataset.memberIndex, 10);
    btn.classList.toggle('active', idx === activeIndex);
  });
  // Also rebuild the XP bar since that changes with active member
  _rebuildXpBar(activeIndex);
}

function _rebuildXpBar(activeIndex) {
  const bar = document.getElementById('equip-party-bar');
  if (!bar) return;
  document.getElementById('equip-xp-wrap')?.remove();
  document.getElementById('equip-xp-name')?.remove();
  const m = party[activeIndex];
  if (!m || m.isEmpty) return;
  _appendXpBar(bar, m);
}

function buildPartyBar(activeIndex) {
  const bar = document.getElementById('equip-party-bar');
  if (!bar) return;
  bar.innerHTML = '';

  // ── Portrait cluster (left) ──
  const portraits = document.createElement('div');
  portraits.id = 'equip-party-portraits';
  party.forEach((m, i) => {
    const memEl = document.createElement('button');
    memEl.type = 'button';
    memEl.className = 'equip-party-member';
    memEl.dataset.memberIndex = i;
    if (m.isEmpty) memEl.classList.add('empty');
    if (i === activeIndex) memEl.classList.add('active');
    memEl.title = m.isEmpty ? 'Empty Slot' : m.name;

    if (!m.isEmpty) {
      if (m.image) {
        const img = document.createElement('img');
        img.src = asset(m.image);
        img.alt = m.name;
        memEl.appendChild(img);
      } else {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        drawPortrait(canvas, m);
        memEl.appendChild(canvas);
      }

      memEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        memEl.classList.add('transfer-target');
      });
      memEl.addEventListener('dragleave', () => {
        memEl.classList.remove('transfer-target');
      });
      memEl.addEventListener('drop', (e) => {
        e.preventDefault();
        memEl.classList.remove('transfer-target');
        const data = JSON.parse(e.dataTransfer.getData('application/json'));
        if (data.fromChar === i) return;
        transferItem(data.fromChar, i, data.invIndex);
      });
    }

    const slot = document.createElement('div');
    slot.className = 'equip-member-slot';
    slot.appendChild(memEl);
    portraits.appendChild(slot);
  });
  bar.appendChild(portraits);
  _appendXpBar(bar, party[activeIndex]);
}

function _appendXpBar(bar, m) {
  if (!m || m.isEmpty) return;
  const xpWrap = document.createElement('div');
  xpWrap.id = 'equip-xp-wrap';

  const labelRow = document.createElement('div');
  labelRow.id = 'equip-xp-label-row';

  const nextXP = getNextLevelXP(m);
  const currXPThreshold = getCurrentLevelThreshold(m);

  const levelSpan = document.createElement('span');
  levelSpan.id = 'equip-xp-level';
  levelSpan.textContent = `Lv. ${m.level ?? 0}`;

  const xpText = document.createElement('span');
  xpText.id = 'equip-xp-text';
  if (nextXP !== null) {
    const currentProgress = (m.xp ?? 0) - currXPThreshold;
    const neededForNext = nextXP - currXPThreshold;
    xpText.textContent = `${currentProgress} / ${neededForNext} XP`;
  } else {
    xpText.textContent = `${m.xp ?? 0} XP  ·  MAX LEVEL`;
  }

  labelRow.appendChild(levelSpan);
  labelRow.appendChild(xpText);

  const track = document.createElement('div');
  track.id = 'equip-xp-bar-track';

  const fill = document.createElement('div');
  fill.id = 'equip-xp-bar-fill';
  const pct = nextXP ? Math.min(100, (((m.xp ?? 0) - currXPThreshold) / (nextXP - currXPThreshold)) * 100) : 100;
  fill.style.width = pct + '%';

  track.appendChild(fill);

  xpWrap.appendChild(labelRow);
  xpWrap.appendChild(track);

  const nameSpan = document.createElement('span');
  nameSpan.id = 'equip-xp-name';
  nameSpan.textContent = m.name;

  bar.appendChild(xpWrap);
  bar.appendChild(nameSpan);
}


/**
 * Moves an item from one character's inventory to another's.
 */
function transferItem(fromIdx, toIdx, invIndex) {
  const from = party[fromIdx];
  const to = party[toIdx];
  if (!from || !to || to.isEmpty) return;

  const item = from.inventory[invIndex];
  if (!item) return;

  const freePos = to.inventory.indexOf(null);
  if (freePos === -1) {
    showMessage(`${to.name}'s inventory is full!`);
    return;
  }

  // Move the item
  from.inventory[invIndex] = null;
  to.inventory[freePos] = item;

  playItemSound(item.name, item.slot);

  // Refresh the current view
  renderModal(activeCharIndex);
  refreshPartyCards();
}

// ─────────────────────────────────────────────
//  SKILL POTENCY FORMATTER
// ─────────────────────────────────────────────

/**
 * Returns a short, human-readable string describing the effective potency of a
 * skill for a given party member, factoring in their current stats and equipment.
 * Returns null for skills that have no meaningful magnitude (e.g. utility skills).
 */
export function _formatSkillPotency(skillName, member) {
  const skillDef = SKILLS_DATA[skillName];
  if (!skillDef || (!skillDef.magnitude && !skillDef.magnitudeFormula)) return null;
  const mag = resolveSkillMagnitude(skillName, skillDef, member);
  switch (skillDef.effectType) {
    case 'partyHeal':
    case 'singleHeal':
      return `Heals ${Math.round(mag)} HP`;
    case 'damageReduction':
      return `Reduces damage by ${Math.min(Math.round(mag), 100)}%`;
    case 'damageMultiplier':
      return `+${Math.round((mag - 1) * 100)}% damage`;
    case 'spellDamageMultiplier':
      return `×${mag.toFixed(1)} spell damage`;
    case 'attackSpeedMultiplier':
      if (skillDef.effectTarget === 'monster') return `Monster attack delay ×${mag.toFixed(1)}`;
      return `Attack delay ×${mag.toFixed(2)}`;
    case 'defenceMultiplier':
      if (skillDef.effectTarget === 'self') return `+${Math.round((mag - 1) * 100)}% defence`;
      return `-${Math.round((1 - mag) * 100)}% monster defence`;
    default:
      return null;
  }
}

// ─────────────────────────────────────────────
//  ITEM TOOLTIP
// ─────────────────────────────────────────────
const TOOLTIP_OFFSET_X = 14;
const TOOLTIP_OFFSET_Y = 14;

let _shiftHeld = false;
let _activeTooltipState = null;

function _ratingClass(rating) {
  if (rating === 'better') return 'detail-stat-better';
  if (rating === 'worse') return 'detail-stat-worse';
  return '';
}

function _ratingAttr(rating) {
  const cls = _ratingClass(rating);
  return cls ? ` class="${cls}"` : '';
}

/**
 * Shared helper — renders elemental resistances as a list of `detail-onhit-item`
 * rows, matching the style used in regular item tooltips.
 * @param {Object} resistances  e.g. { fire: 5, ice: 5, ... }
 * @param {Object|null} [ratings]  optional map of elem -> 'better'|'worse'
 * @returns {string}  HTML string
 */
function _renderElementalResistancesHtml(resistances, ratings = null) {
  return Object.entries(resistances).map(([elem, val]) => {
    const elemDef = ELEMENTS[elem];
    const color = elemDef?.color ?? '#c8b080';
    const symbol = elemDef?.symbol ?? '';
    const name = elemDef?.name ?? elem;
    const sign = val >= 0 ? '+' : '';
    const pct = Math.round(val);
    const rCls = _ratingClass(ratings?.[elem]);
    return `<div class="detail-onhit-item" style="--onhit-color:${color}">
        <span><span style="color:${color};">${symbol}</span> ${name} Res</span>
        <span${rCls ? ` class="${rCls}"` : ''}>${sign}${pct}%</span>
      </div>`;
  }).join('');
}

function _refreshActiveTooltip() {
  if (!_activeTooltipState) return;
  const { item, mouseX, mouseY, preferAbove, showBuyPrice, compareMember } = _activeTooltipState;
  showTooltip(item, mouseX, mouseY, preferAbove, showBuyPrice, compareMember);
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Shift' && !_shiftHeld) {
      _shiftHeld = true;
      _refreshActiveTooltip();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' && _shiftHeld) {
      _shiftHeld = false;
      _refreshActiveTooltip();
    }
  });
  window.addEventListener('blur', () => {
    if (_shiftHeld) {
      _shiftHeld = false;
      _refreshActiveTooltip();
    }
  });
}

function positionTooltip(mouseX, mouseY, preferAbove = false) {
  const panel = document.getElementById('item-detail-panel');
  const comparePanel = document.getElementById('item-compare-panel');
  const pw = panel.offsetWidth || 220;
  const ph = panel.offsetHeight || 120;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 8;

  // Default: place to the right of cursor
  let x = mouseX + TOOLTIP_OFFSET_X;

  // Decide vertical position based on preference or screen position
  let y;
  if (preferAbove) {
    y = mouseY - ph - TOOLTIP_OFFSET_Y;
    if (y < 8) y = mouseY + TOOLTIP_OFFSET_Y;
  } else {
    y = mouseY + TOOLTIP_OFFSET_Y;
    if (y + ph > vh - 8) y = mouseY - ph - TOOLTIP_OFFSET_Y;
  }

  // Flip left if it would overflow the right edge
  if (x + pw > vw - 8) x = mouseX - pw - TOOLTIP_OFFSET_X;
  x = Math.max(8, Math.min(x, vw - pw - 8));
  y = Math.max(8, Math.min(y, vh - ph - 8));

  panel.style.left = x + 'px';
  panel.style.top = y + 'px';

  // Position side-by-side equipped comparison panel if visible
  if (comparePanel && !comparePanel.classList.contains('detail-hidden')) {
    const cw = comparePanel.offsetWidth || 220;
    const ch = comparePanel.offsetHeight || 120;
    // Prefer placing to the right of the hovered tooltip; flip left if needed
    let cx = x + pw + gap;
    if (cx + cw > vw - 8) {
      const leftCx = x - cw - gap;
      if (leftCx >= 8) {
        cx = leftCx;
      } else {
        // Fit both panels within viewport horizontally
        x = Math.max(8, vw - 8 - pw - gap - cw);
        panel.style.left = x + 'px';
        cx = x + pw + gap;
      }
    }
    const cy = Math.max(8, Math.min(y, vh - ch - 8));
    comparePanel.style.left = cx + 'px';
    comparePanel.style.top = cy + 'px';
  }
}

function _prettyJob(key) {
  const n = normalizeJob(key);
  if (!n) return '';
  return n.split('-').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
}

function _formatJobList(job) {
  const list = Array.isArray(job) ? job : [job];
  return list.map(_prettyJob).filter(Boolean).join(' / ');
}

function populateTooltip(obj, showBuyPrice = false, compareMember = null) {
  if (!obj) return;
  const isSkill = !!obj.isSkill;
  const isCustom = !!obj.isCustom;
  const isStatusEffect = !!obj.isStatusEffect;
  const nameEl = document.getElementById('item-detail-name');
  const slotEl = document.getElementById('item-detail-slot');
  const actionEl = document.getElementById('item-detail-action');
  const descEl = document.getElementById('item-detail-desc');
  const statsEl = document.getElementById('item-detail-stats');
  const hintEl = document.getElementById('item-detail-compare-hint');
  const comparePanel = document.getElementById('item-compare-panel');

  // Reset any inline style overrides that may have been applied by a previous call
  slotEl.style.color = '';
  slotEl.style.display = '';
  actionEl.style.display = '';
  descEl.style.display = '';
  statsEl.style.borderTop = '';
  statsEl.style.paddingTop = '';
  if (hintEl) {
    hintEl.style.display = 'none';
    hintEl.innerHTML = '';
  }
  if (comparePanel) {
    comparePanel.classList.add('detail-hidden');
    comparePanel.innerHTML = '';
  }

  if (obj.name === 'Gold Coins' && obj.quantity) {
    nameEl.textContent = `${obj.quantity} ${obj.name}`;
  } else {
    nameEl.textContent = obj.hq ? hqDisplayName(obj.name) : obj.name;
  }

  if (isStatusEffect) {
    if (obj.setDef) {
      // Name already includes "Set Bonus" (e.g. "Wizard's Regalia Set Bonus").
      // Hide the slot/action/desc rows entirely so their flex-gap doesn't create
      // a blank space under the title, and strip the stats border/padding too.
      slotEl.style.display = 'none';
      actionEl.style.display = 'none';
      descEl.style.display = 'none';
      statsEl.style.display = 'flex';
      statsEl.style.flexDirection = 'column';
      statsEl.style.gap = '4px';
      statsEl.style.borderTop = 'none';
      statsEl.style.paddingTop = '0';

      const setDef = obj.setDef;
      const b = setDef.bonus || {};
      let html = '';

      if (b.statBonuses || b.skillBonuses) {
        html += '<div class="detail-skillbonus-list" style="display:flex;flex-direction:column;gap:4px;">';
        if (b.statBonuses) {
          html += Object.entries(b.statBonuses)
            .filter(([, v]) => v !== 0)
            .map(([stat, v]) => {
              const labelMap = { hp: 'Max HP', mp: 'Max MP', sp: 'Max SP' };
              const label = labelMap[stat] ?? (stat.charAt(0).toUpperCase() + stat.slice(1));
              const color = v > 0 ? '#70c870' : '#c87070';
              const sign = v > 0 ? '+' : '';
              return `<div class="detail-skillbonus-item" style="--sb-color:${color}"><span>${label}</span><span>${sign}${v}</span></div>`;
            }).join('');
        }
        if (b.skillBonuses) {
          const BONUS_LABELS = { all: 'All Skills', healing: 'Healing', buff: 'Buff', debuff: 'Debuff', fire: 'Fire Magic', shieldBlock: 'Shield Block', trapDamage: 'Trap Damage', critChanceBonus: 'Crit Chance' };
          html += Object.entries(b.skillBonuses).map(([key, val]) => {
            const label = BONUS_LABELS[key] ?? key;
            const sign = val >= 0 ? '+' : '';
            const valStr = key === 'critChanceBonus' ? `${sign}${Math.round(val * 100)}%` : `${sign}${val}`;
            return `<div class="detail-skillbonus-item"><span>${label}</span><span>${valStr}</span></div>`;
          }).join('');
        }
        html += '</div>';
      }

      if (b.elementalResistances) {
        // Use the shared helper so symbols, colours and layout match item tooltips.
        html += '<div class="detail-elemdmg-list" style="display:flex;flex-direction:column;gap:4px;margin-top:4px;">';
        html += _renderElementalResistancesHtml(b.elementalResistances);
        html += '</div>';
      }

      statsEl.innerHTML = html;
      return;
    }

    const isDebuff = obj.type === 'debuff';
    slotEl.textContent = isDebuff ? 'Debuff' : 'Buff';
    slotEl.style.color = isDebuff ? '#c06060' : '#60c060';
    actionEl.textContent = obj.duration ? `Duration: ${obj.duration}s` : '';
    descEl.textContent = obj.description ?? '';
    statsEl.style.display = 'none';
    return;
  }

  if (isSkill) {
    slotEl.textContent = 'Skill type: ' + (obj.type || 'Generic');
    actionEl.textContent = obj.cooldownMs ? `Cooldown: ${obj.cooldownMs / 1000}s` : '';
    descEl.textContent = obj.description;
    const skillRows = [];
    if (obj.type === 'buff' && obj.durationMs != null) skillRows.push(`<div class="detail-stat-row"><span>Duration</span><span>${obj.durationMs / 1000}s</span></div>`);
    if (obj.potency) skillRows.push(`<div class="detail-stat-row"><span style="color:#c0a0f8">${obj.potency}</span></div>`);
    statsEl.style.display = skillRows.length ? 'flex' : 'none';
    statsEl.style.flexDirection = 'column';
    statsEl.innerHTML = skillRows.join('');
    return;
  }

  // ── Spells ──
  if (obj.slot === 'spell') {
    const spellDef = SPELLS.find(s => s.name === obj.name);
    const spellType = spellDef?.type ?? obj.type ?? '';
    const typeIcon = SPELL_TYPE_ICONS[spellType];
    slotEl.innerHTML = typeIcon
      ? `<span style="color:${typeIcon.color};margin-right:5px;font-size:13px">${typeIcon.symbol}</span>${spellType}`
      : spellType;
    actionEl.textContent = 'Target: ' + (spellDef?.target ?? '');
    descEl.textContent = spellDef?.description ?? obj.description ?? '';
    const rows = [];
    if (spellDef?.magnitudeFormula) rows.push(`<div class="detail-stat-row"><span>Magnitude</span><span>${spellDef.magnitudeFormula}${spellDef.magnitudeScale != null ? ' × ' + spellDef.magnitudeScale : ''}</span></div>`);
    if (spellDef?.element) {
      const elemDef = ELEMENTS[spellDef.element];
      const color = elemDef?.color ?? '#c8b080';
      const symbol = elemDef?.symbol ?? '';
      const name = elemDef?.name ?? spellDef.element;
      rows.push(`<div class="detail-stat-row"><span>Element</span><span style="color:${color}">${symbol} ${name}</span></div>`);
    }
    if (spellType === 'buff' && spellDef?.statusDuration != null) rows.push(`<div class="detail-stat-row"><span>Duration</span><span>${spellDef.statusDuration}s</span></div>`);
    rows.push(`<div class="detail-stat-row"><span>MP Cost</span><span>${spellDef?.mpCost ?? '?'}</span></div>`);
    statsEl.innerHTML = rows.join('');
    statsEl.style.display = 'flex';
    statsEl.style.flexDirection = 'column';
    return;
  }

  // Reset statsEl for items (since skills might have changed its innerHTML)
  statsEl.innerHTML = '';

  if (isCustom) {
    slotEl.textContent = '';
    actionEl.textContent = '';
    descEl.textContent = obj.description;
    statsEl.style.display = 'none';
    return;
  }

  statsEl.style.display = 'flex';
  const def = getItemDef(obj.name);

  // ── Potions & loot: simplified tooltip (description + value + weight only) ──
  const isConsumable = def?.type === 'potion' || def?.slot === 'loot' || def?.type === 'stance-tome' || def?.type === 'trapper-manual';
  if (isConsumable) {
    slotEl.textContent = '';
    actionEl.textContent = '';
    // Show description with live effect numbers substituted in for potions.
    // Handles three potion shapes:
    //   • simple restore:  { value: 25 }                  → one number
    //   • timed party:     { duration: 60 }               → one number
    //   • stat-boost:      { duration: 60, stats: {…:5} } → two numbers (duration, then stat)
    // Numbers are replaced left-to-right so descriptions like "For 60 seconds,
    // INT and RES are increased by 5." render correctly.
    let descText = def.description ?? '';
    if (def.type === 'potion' && def.effect) {
      const scaledEff = obj.hq ? scaleHqPotionEffect(def.effect) : def.effect;
      const numbers = [];
      if (typeof scaledEff.duration === 'number') numbers.push(scaledEff.duration);
      if (scaledEff.stats && typeof scaledEff.stats === 'object') {
        const firstVal = Object.values(scaledEff.stats).find(v => typeof v === 'number');
        if (typeof firstVal === 'number') numbers.push(firstVal);
      } else if (typeof scaledEff.value === 'number') {
        numbers.push(scaledEff.value);
      }
      if (numbers.length > 0) {
        let idx = 0;
        descText = descText.replace(/\d+/g, (match) => {
          if (idx < numbers.length) return String(numbers[idx++]);
          return match;
        });
      }
    }
    descEl.textContent = descText;

    let valueDisplay;
    if (obj.name === 'Gold Coins' && obj.quantity) {
      valueDisplay = obj.quantity;
    } else {
      valueDisplay = showBuyPrice ? def.value : Math.max(1, Math.ceil(def.value / 10));
    }

    const jobRow = def.job
      ? `<div class="detail-stat-row" id="detail-row-job">
          <span>Class</span>
          <span id="item-detail-job">${_formatJobList(def.job)}</span>
      </div>`
      : '';
    statsEl.innerHTML = `
      <div class="detail-stat-row" id="detail-row-weight">
          <span>Weight</span>
          <span id="item-detail-weight">${def.weight} kg</span>
      </div>
      <div class="detail-stat-row" id="detail-row-value">
          <span>${showBuyPrice ? 'Buy Price' : 'Sell Value'}</span>
          <span id="item-detail-value">${valueDisplay} gp</span>
      </div>
      ${jobRow}
    `;
    return;
  }

  const cmp = compareMember
    ? computeItemComparison(compareMember, obj, { staminaDrainScale: getPartyStaminaDrainScale() })
    : null;
  const isComparingNow = !!(cmp && !cmp.isEmptySlot && !cmp.isIdenticalItem && _shiftHeld);

  // Top comparison hint on hovered inventory item
  if (cmp && hintEl) {
    hintEl.style.display = 'block';
    if (cmp.isEmptySlot) {
      hintEl.innerHTML = `<span class="detail-compare-empty">Empty slot (${cmp.targetLabel})</span>`;
    } else if (cmp.isIdenticalItem) {
      hintEl.innerHTML = `<span class="detail-compare-same">Same as equipped (${cmp.targetLabel})</span>`;
    } else if (_shiftHeld) {
      hintEl.innerHTML = cmp.isDualWield ? `Comparing with both hands` : `Comparing with equipped`;
    } else {
      hintEl.innerHTML = `Hold <kbd>Shift</kbd> to compare`;
    }
  }

  const headerInfo = _getGearHeaderInfo(obj, def);
  slotEl.textContent = headerInfo.slotText;
  if (headerInfo.slotColor) slotEl.style.color = headerInfo.slotColor;
  actionEl.textContent = headerInfo.actionText;
  descEl.textContent = '';

  statsEl.innerHTML = _buildGearStatsHtml(obj, def, {
    showBuyPrice,
    ratings: isComparingNow ? cmp.hoveredRatings : null,
    canEquipByJob: cmp ? cmp.canEquipByJob : true,
    setChanges: isComparingNow ? cmp.setChanges : null,
  });

  // Render side-by-side equipped item tooltip(s) when Shift is held
  if (isComparingNow && comparePanel) {
    const showSlotInBadge = cmp.equippedItems.length > 1;
    comparePanel.innerHTML = cmp.equippedItems.map((eqItem, idx) => {
      const eqDef = getItemDef(eqItem.name);
      const eqHeader = _getGearHeaderInfo(eqItem, eqDef);
      const eqName = eqItem.hq ? hqDisplayName(eqItem.name) : eqItem.name;
      const slotBadge = showSlotInBadge && cmp.equippedSlotLabels?.[idx]
        ? `Equipped · ${cmp.equippedSlotLabels[idx]}`
        : 'Equipped';
      const eqStatsHtml = _buildGearStatsHtml(eqItem, eqDef, {
        showBuyPrice: false,
        ratings: cmp.equippedRatingsList?.[idx] ?? cmp.equippedRatings,
        canEquipByJob: true,
        setChanges: null,
      });
      return `
        <div class="item-compare-card">
          <div class="item-compare-badge">${slotBadge}</div>
          <div class="item-compare-name">${eqName}</div>
          <div class="item-compare-slot"${eqHeader.slotColor ? ` style="color:${eqHeader.slotColor}"` : ''}>${eqHeader.slotText}</div>
          ${eqHeader.actionText ? `<div class="item-compare-action">${eqHeader.actionText}</div>` : ''}
          <div class="item-compare-stats">${eqStatsHtml}</div>
        </div>
      `;
    }).join('');
    comparePanel.classList.remove('detail-hidden');
  }
}

function _getGearHeaderInfo(obj, def) {
  const isMainSpellbook = def?.isSpellBook === true;
  const isSpellbook = (def?.type === 'spellbook');

  let slotText;
  let slotColor = '';
  if (def?.partyPotion) {
    slotText = 'Party Potion';
    slotColor = '#ffd700';
  } else {
    const slotKey = def?.slot ?? obj.slot;
    const slotLabel = SLOT_LABELS[slotKey] ?? (slotKey ? slotKey.charAt(0).toUpperCase() + slotKey.slice(1) : 'Item');
    slotText = (isSpellbook || isMainSpellbook) ? 'Type: Spellbook' : ('Slot: ' + slotLabel);
  }

  let actionText;
  if (isSpellbook) {
    actionText = 'Learns: ' + (def.spellName || 'None');
  } else if (isMainSpellbook) {
    actionText = 'Right-click to select a spell for your hands';
  } else {
    actionText = def?.attackType ? 'Attack: ' + def.attackType.charAt(0).toUpperCase() + def.attackType.slice(1) : '';
  }

  return { slotText, slotColor, actionText };
}

function _buildGearStatsHtml(obj, def, { showBuyPrice = false, ratings = null, canEquipByJob = true, setChanges = null } = {}) {
  const isMainSpellbook = def?.isSpellBook === true;
  const isAmmo = (def?.slot === 'ammo') && !isMainSpellbook;
  const isSpellbook = (def?.type === 'spellbook');
  const hasDefence = !isAmmo && !isMainSpellbook && def?.defence != null && def.defence > 0;
  const hasBlock = !isAmmo && !isMainSpellbook && def?.blockChance != null && def.blockChance > 0;
  const hasScaling = !isAmmo && !isMainSpellbook && def?.statWeights != null && def?.attackType != null;
  const hasStatChange = isSpellbook && def?.requiredInt;
  const hasStatBonus = !isSpellbook && def?.statBonuses && Object.values(def.statBonuses).some(v => v !== 0);
  const hasSkillBonus = def?.skillBonuses && Object.keys(def.skillBonuses).length > 0;
  const hasSkillDurationBonus = def?.skillDurationBonusMs != null && def.skillDurationBonusMs !== 0;
  const hasTrapDisarmBonus = def?.trapDisarmBonus != null && def.trapDisarmBonus !== 0;
  const hasHpRegen = def?.hpRegen?.amount > 0 && def?.hpRegen?.interval > 0;
  const hasSpecialBonuses = Array.isArray(def?.specialBonuses) && def.specialBonuses.length > 0;
  const hasOnHitEffects = def?.onHitEffects && def.onHitEffects.length > 0;
  const hasFamilyBonus = def?.familyBonus && (Array.isArray(def.familyBonus) ? def.familyBonus.length > 0 : Object.keys(def.familyBonus).length > 0);
  const hasElementalDamage = def?.elementalDamage && Object.keys(def.elementalDamage).length > 0;
  const hasElementalResistances = def?.elementalResistances && Object.keys(def.elementalResistances).length > 0;
  const hasWeaponSkill = def?.weaponSkill != null;
  const hasStaminaDrain = def?.staminaDrain != null;
  const hasDelay = def?.delay != null;
  const hasBonusList = hasStatBonus || hasSkillBonus || hasSkillDurationBonus || hasTrapDisarmBonus || hasHpRegen || hasSpecialBonuses;
  const hasJob = !!def?.job;

  const parts = [];

  if (hasWeaponSkill) {
    parts.push(_renderWeaponSkillTooltipCard(obj, def));
  }

  if (!isAmmo && !isSpellbook && !isMainSpellbook) {
    const effBaseDmg = def?.baseDamage != null
      ? def.baseDamage + (obj.hq ? getHqWeaponDamageBonus(def) : 0)
      : null;
    const dmgVal = effBaseDmg != null ? effBaseDmg : '—';
    const dmgAttr = effBaseDmg != null ? _ratingAttr(ratings?.core?.baseDamage) : '';
    parts.push(`<div class="detail-stat-row"><span>Attack Power</span><span${dmgAttr}>${dmgVal}</span></div>`);
  }

  if (hasStaminaDrain && !isAmmo) {
    const spVal = Math.round(def.staminaDrain * 5 * getPartyStaminaDrainScale() * 100) / 100;
    parts.push(`<div class="detail-stat-row"><span>SP / Attack</span><span${_ratingAttr(ratings?.core?.staminaDrain)}>${spVal} SP</span></div>`);
  }

  if (hasDelay && !isAmmo) {
    parts.push(`<div class="detail-stat-row"><span>Attack Delay</span><span${_ratingAttr(ratings?.core?.delay)}>${def.delay}s</span></div>`);
  }

  if (hasDefence) {
    const effDef = def.defence + (obj.hq ? getHqDefenceBonus(def) : 0);
    parts.push(`<div class="detail-stat-row"><span>Defence</span><span${_ratingAttr(ratings?.core?.defence)}>${effDef}</span></div>`);
  }

  if (hasBlock) {
    parts.push(`<div class="detail-stat-row"><span>Block</span><span${_ratingAttr(ratings?.core?.blockChance)}>${def.blockChance}%</span></div>`);
  }

  if (hasStatChange) {
    parts.push(`<div class="detail-stat-row"><span>Requires</span><span style="color:#ff8080">${def.requiredInt} Intelligence</span></div>`);
  }

  if (hasScaling) {
    const weights = def.statWeights;
    const sp = [];
    if (weights.str > 0) sp.push(`STR ${Math.round(weights.str * 100)}%`);
    if (weights.dex > 0) sp.push(`DEX ${Math.round(weights.dex * 100)}%`);
    if (weights.intelligence > 0) sp.push(`INT ${Math.round(weights.intelligence * 100)}%`);
    if (weights.vitality > 0) sp.push(`VIT ${Math.round(weights.vitality * 100)}%`);
    if (weights.resilience > 0) sp.push(`RES ${Math.round(weights.resilience * 100)}%`);
    parts.push(`<div class="detail-stat-row"><span>Stat Scaling</span><span>${sp.join(' · ')}</span></div>`);
  }

  if (isAmmo) {
    parts.push(`<div class="detail-stat-row"><span>Dmg Multiplier</span><span${_ratingAttr(ratings?.core?.damageModifier)}>×${def?.damageModifier ?? 1.0}</span></div>`);
    parts.push(`<div class="detail-stat-row"><span>Damage Type</span><span>${(def?.damageType ?? 'normal').toUpperCase()}</span></div>`);
  }

  if (!isMainSpellbook) {
    const weightVal = def != null ? `${def.weight} kg` : '—';
    parts.push(`<div class="detail-stat-row"><span>Weight</span><span${_ratingAttr(ratings?.core?.weight)}>${weightVal}</span></div>`);
    const valueText = def != null ? `${showBuyPrice ? def.value : Math.max(1, Math.ceil(def.value / 10))} gp` : '—';
    parts.push(`<div class="detail-stat-row"><span>${showBuyPrice ? 'Buy Price' : 'Sell Value'}</span><span>${valueText}</span></div>`);
  }

  if (hasJob) {
    const jobStyle = !canEquipByJob ? ' style="color:#e06060"' : '';
    parts.push(`<div class="detail-stat-row"><span>Class</span><span${jobStyle}>${_formatJobList(def.job)}</span></div>`);
  }

  if (hasBonusList) {
    const BONUS_LABELS = { all: 'All Skills', healing: 'Healing', buff: 'Buff', debuff: 'Debuff', fire: 'Fire Magic', elementalSpellDamage: 'Elemental Spell Dmg' };
    let bonusHtml = '';

    if (hasStatBonus) {
      bonusHtml += Object.entries(def.statBonuses)
        .filter(([, v]) => v !== 0)
        .map(([stat, v]) => {
          const labelMap = { hp: 'Max HP', mp: 'Max MP', sp: 'Max SP' };
          const label = labelMap[stat] ?? (stat.charAt(0).toUpperCase() + stat.slice(1));
          const color = v > 0 ? '#70c870' : '#c87070';
          const sign = v > 0 ? '+' : '';
          return `<div class="detail-skillbonus-item" style="--sb-color:${color}"><span>${label}</span><span${_ratingAttr(ratings?.statBonuses?.[stat])}>${sign}${v}</span></div>`;
        }).join('');
    }

    if (hasSkillBonus) {
      bonusHtml += Object.entries(def.skillBonuses).map(([key, val]) => {
        const label = BONUS_LABELS[key] ?? key;
        const valStr = key === 'elementalSpellDamage' ? `+${Math.round(val * 100)}%` : `+${val}`;
        return `<div class="detail-skillbonus-item"><span>${label}</span><span${_ratingAttr(ratings?.skillBonuses?.[key])}>${valStr}</span></div>`;
      }).join('');
    }

    if (hasSkillDurationBonus) {
      const secs = def.skillDurationBonusMs / 1000;
      bonusHtml += `<div class="detail-skillbonus-item"><span>Skill Duration</span><span${_ratingAttr(ratings?.skillDurationBonusMs)}>+${secs}s</span></div>`;
    }

    if (hasTrapDisarmBonus) {
      bonusHtml += `<div class="detail-skillbonus-item"><span>Disarm Trap</span><span${_ratingAttr(ratings?.trapDisarmBonus)}>+${Math.round(def.trapDisarmBonus * 100)}%</span></div>`;
    }

    if (hasHpRegen) {
      const { amount, interval } = def.hpRegen;
      bonusHtml += `<div class="detail-skillbonus-item" style="--sb-color:#70c870"><span>HP Regen</span><span>+${amount} / ${interval}s</span></div>`;
    }

    if (hasSpecialBonuses) {
      for (const text of def.specialBonuses) {
        bonusHtml += `<div class="detail-skillbonus-item detail-skillbonus-item--single" style="--sb-color:#c8a84a"><span>${text}</span></div>`;
      }
    }

    parts.push(`<div class="detail-skillbonus-list" style="display:flex">${bonusHtml}</div>`);
  }

  if (hasOnHitEffects) {
    const ONHIT_OVERRIDES = { lifesteal: { name: 'Lifesteal', color: '#c03040' } };
    const onHitHtml = def.onHitEffects.map(({ effectId, chance, amount }) => {
      const override = ONHIT_OVERRIDES[effectId];
      const effectDef = STATUS_EFFECT_DEFS[effectId];
      const name = override?.name ?? effectDef?.name ?? effectId;
      const color = override?.color ?? effectDef?.color ?? '#c8b080';
      const pct = chance != null ? Math.round(chance * 100) + '%' : '100%';
      const suffix = amount != null ? ` (${amount})` : '';
      return `<div class="detail-onhit-item" style="--onhit-color:${color}"><span>${name}${suffix}</span><span>${pct} chance</span></div>`;
    }).join('');
    parts.push(`<div class="detail-onhit-list" style="display:flex">${onHitHtml}</div>`);
  }

  if (hasFamilyBonus) {
    const entries = Array.isArray(def.familyBonus)
      ? def.familyBonus
      : Object.entries(def.familyBonus).map(([family, bonus]) => ({ family, bonus }));
    const fbHtml = entries.map(({ family, bonus }) => {
      const label = family.charAt(0).toUpperCase() + family.slice(1) + 's';
      const sign = bonus >= 0 ? '+' : '';
      return `<div class="detail-familybonus-item"><span>vs. ${label}</span><span${_ratingAttr(ratings?.familyBonus?.[family])}>${sign}${bonus} dmg</span></div>`;
    }).join('');
    parts.push(`<div class="detail-familybonus-list" style="display:flex">${fbHtml}</div>`);
  }

  if (hasElementalDamage) {
    const elemDmgHtml = Object.entries(def.elementalDamage).map(([key, value]) => {
      const isPercent = key.endsWith('Percent');
      const elem = isPercent ? key.slice(0, -7) : key;
      const elemDef = ELEMENTS[elem];
      const color = elemDef?.color ?? '#c8b080';
      const symbol = elemDef?.symbol ?? '';
      const label = elemDef?.name ?? elem.charAt(0).toUpperCase() + elem.slice(1);
      const sign = value >= 0 ? '+' : '';
      const valueText = isPercent ? `${sign}${value}% dmg` : `${sign}${value} dmg`;
      return `<div class="detail-onhit-item" style="--onhit-color:${color}"><span><span style="color:${color};">${symbol}</span> ${label}</span><span${_ratingAttr(ratings?.elementalDamage?.[key])}>${valueText}</span></div>`;
    }).join('');
    parts.push(`<div class="detail-elemdmg-list" style="display:flex">${elemDmgHtml}</div>`);
  }

  if (hasElementalResistances) {
    parts.push(`<div class="detail-elemdmg-list" style="display:flex">${_renderElementalResistancesHtml(def.elementalResistances, ratings?.elementalResistances ?? null)}</div>`);
  }

  if (setChanges && (setChanges.gained.length > 0 || setChanges.lost.length > 0)) {
    const setRows = [];
    for (const setName of setChanges.gained) {
      setRows.push(`<div class="detail-compare-set-gain">★ Completes ${setName}</div>`);
    }
    for (const setName of setChanges.lost) {
      setRows.push(`<div class="detail-compare-set-loss">✕ Breaks ${setName}</div>`);
    }
    parts.push(`<div class="detail-compare-set-banner">${setRows.join('')}</div>`);
  }

  return parts.join('');
}

function _renderWeaponSkillTooltipCard(obj, def) {
  const ws = def.weaponSkill;
  const theme = getWeaponSkillTheme(def);
  const cdSec = Math.round((ws.cooldownMs ?? 60000) / 1000);
  const rows = formatWeaponSkillEffects(ws, def);
  const linesHtml = rows.map((row) => {
    const symHtml = row.symbol ? `<span style="color:${row.color};">${row.symbol}</span> ` : '';
    return `<div class="detail-onhit-item" style="--onhit-color:${row.color}"><span>${symHtml}${row.label}</span><span>${row.value}</span></div>`;
  }).join('');

  let metaHtml;
  if (typeof obj?._wsCooldownRemainingMs === 'number') {
    if (obj._wsCooldownRemainingMs <= 0) {
      metaHtml = `<span class="detail-weaponskill-status is-ready">Ready · Right-click</span><span>${cdSec}s CD</span>`;
    } else {
      const remSec = Math.max(1, Math.ceil(obj._wsCooldownRemainingMs / 1000));
      metaHtml = `<span class="detail-weaponskill-status is-cooling">Recharging ${remSec}s</span><span>${cdSec}s CD</span>`;
    }
  } else {
    metaHtml = `<span>Weapon Skill · Right-click</span><span>${cdSec}s CD</span>`;
  }

  const colorStyle = theme ? ` style="--ws-color:${theme.color};--ws-rgb:${theme.rgb}"` : '';
  const iconHtml = theme ? `<span class="detail-weaponskill-icon">${theme.svg}</span>` : '';
  const tagHtml = theme ? `<span class="detail-weaponskill-tag">${theme.label}</span>` : '';

  return `<div class="detail-weaponskill-card"${colorStyle}><div class="detail-weaponskill-top">${iconHtml}<span class="detail-weaponskill-title">${ws.name}</span>${tagHtml}</div>${linesHtml ? `<div class="detail-weaponskill-effects">${linesHtml}</div>` : ''}<div class="detail-weaponskill-meta">${metaHtml}</div></div>`;
}

export function showTooltip(item, mouseX, mouseY, preferAbove = false, showBuyPrice = false, compareMember = null) {
  if (!item) { hideTooltip(); return; }
  _activeTooltipState = { item, mouseX, mouseY, preferAbove, showBuyPrice, compareMember };
  populateTooltip(item, showBuyPrice, compareMember);
  const panel = document.getElementById('item-detail-panel');
  panel.classList.remove('detail-hidden');
  positionTooltip(mouseX, mouseY, preferAbove);
}

export function hideTooltip() {
  _activeTooltipState = null;
  const panel = document.getElementById('item-detail-panel');
  if (panel) panel.classList.add('detail-hidden');
  const comparePanel = document.getElementById('item-compare-panel');
  if (comparePanel) comparePanel.classList.add('detail-hidden');
}

/** Attach hover tooltip listeners to any hoverable item element.
 *  getItem() is called each time to get the current item (may change).
 *  delayMs > 0 defers the tooltip so fast clicks never trigger it.
 *  getCompareMember() optionally returns a party member to enable Shift-to-compare against. */
export function attachTooltipListeners(el, getItem, preferAbove = false, showBuyPrice = false, delayMs = 0, getCompareMember = null) {
  // Remove any existing listeners first
  if (el._tooltipCleanup) {
    el._tooltipCleanup();
    delete el._tooltipCleanup;
  }

  let _delayTimer = null;

  const onEnter = (e) => {
    _shiftHeld = !!e.shiftKey;
    const item = getItem();
    if (!item) return;
    const compareMember = getCompareMember ? getCompareMember() : null;
    if (delayMs > 0) {
      _delayTimer = setTimeout(() => {
        _delayTimer = null;
        const current = getItem();
        const currentMember = getCompareMember ? getCompareMember() : null;
        if (current) showTooltip(current, e.clientX, e.clientY, preferAbove, showBuyPrice, currentMember);
      }, delayMs);
    } else {
      showTooltip(item, e.clientX, e.clientY, preferAbove, showBuyPrice, compareMember);
    }
  };

  const onMove = (e) => {
    _shiftHeld = !!e.shiftKey;
    const panel = document.getElementById('item-detail-panel');
    // While waiting for the delay to fire, don't reposition (tooltip not visible yet)
    if (delayMs > 0 && panel.classList.contains('detail-hidden')) return;
    const item = getItem();
    if (item) {
      const compareMember = getCompareMember ? getCompareMember() : null;
      showTooltip(item, e.clientX, e.clientY, preferAbove, showBuyPrice, compareMember);
    } else {
      hideTooltip();
    }
  };

  const onLeave = () => {
    clearTimeout(_delayTimer);
    _delayTimer = null;
    hideTooltip();
  };

  el.addEventListener('mouseenter', onEnter);
  el.addEventListener('mousemove', onMove);
  el.addEventListener('mouseleave', onLeave);

  // Store cleanup function
  el._tooltipCleanup = () => {
    clearTimeout(_delayTimer);
    _delayTimer = null;
    el.removeEventListener('mouseenter', onEnter);
    el.removeEventListener('mousemove', onMove);
    el.removeEventListener('mouseleave', onLeave);
  };
}

// ─────────────────────────────────────────────
//  CLICK HANDLERS
// ─────────────────────────────────────────────

/**
 * Start a newly equipped weapon's attack delay cooldown as if it had just been
 * used, preventing equip-swapping from bypassing attack cooldowns.
 */
export function _triggerEquipWeaponCooldown(memberIndex, equippedSlot, def, now = performance.now()) {
  if (!def || def.attackType == null) return;
  const m = party[memberIndex];
  const clearTimer = (hand) => {
    if (m?.cooldownTimers?.[hand] != null) {
      clearTimeout(m.cooldownTimers[hand]);
      m.cooldownTimers[hand] = null;
    }
  };
  if (equippedSlot === 'bothHands') {
    lastAttackTimes[`${memberIndex}-left`] = now;
    clearTimer('left');
    clearTimer('right');
  } else if (equippedSlot === 'leftHand') {
    lastAttackTimes[`${memberIndex}-left`] = now;
    clearTimer('left');
  } else if (equippedSlot === 'rightHand') {
    lastAttackTimes[`${memberIndex}-right`] = now;
    clearTimer('right');
  }
}

/**
 * Core equip logic — moves item at invIndex from inventory into the
 * appropriate equipment slot (handles bothHands and regular slots).
 * Shared by left-click and the context menu.
 */
function _equipItem(memberIndex, invIndex) {
  const m = party[memberIndex];
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot change equipment!`);
    return;
  }
  let item = m.inventory[invIndex];
  if (!item) return;

  const def = getItemDef(item.name);
  if (def && !canUseItemByJob(m, def)) {
    const jobs = Array.isArray(def.job) ? def.job.join('/') : def.job;
    showMessage(`Only ${jobs}s can equip ${item.name}.`);
    return;
  }

  m.inventory[invIndex] = null;
  let equippedHandSlot = null;

  if (item.slot === 'bothHands') {
    // Spells in hands are not real inventory items — exclude from displaced count
    const rawDisplaced = [m.equipment.leftHand, m.equipment.rightHand]
      .filter((d) => d !== null && d.slot !== 'spell');
    // Deduplicate: a bothHands weapon occupies both slots; after save/restore the two
    // slots hold separate object instances (JSON round-trip breaks reference equality),
    // so dedup by slot type rather than by reference.
    const displaced = rawDisplaced.filter((d, idx) =>
      d.slot !== 'bothHands' || rawDisplaced.findIndex(x => x.slot === 'bothHands') === idx
    );

    const freeSlots = m.inventory.filter(i => i === null).length;
    if (displaced.length > freeSlots) {
      const cell = document.querySelector(`.inv-cell[data-index="${invIndex}"]`);
      if (cell) {
        cell.style.borderColor = '#c04040';
        setTimeout(() => { cell.style.borderColor = ''; }, 400);
      }
      m.inventory[invIndex] = item;
      return;
    }

    m.equipment.leftHand = item;
    m.equipment.rightHand = item;
    equippedHandSlot = 'bothHands';

    displaced.forEach((d) => {
      const fi = m.inventory.indexOf(null);
      if (fi !== -1) m.inventory[fi] = d.hq ? { name: d.name, slot: d.slot, hq: true } : { name: d.name, slot: d.slot };
    });
  } else if (item.slot === 'hand') {
    // ── Either-hand items: prefer right hand, fall back to left ─────────
    const rhItem = m.equipment.rightHand;
    const lhItem = m.equipment.leftHand;
    const rightOnly = getItemDef(item.name)?.rightHandOnly ?? false;
    const leftOnly = getItemDef(item.name)?.leftHandOnly ?? false;

    let targetSlot;
    if (leftOnly) {
      targetSlot = 'leftHand';
    } else if (rightOnly) {
      targetSlot = 'rightHand';
    } else if (!rhItem || rhItem.slot === 'spell') {
      targetSlot = 'rightHand';
    } else if (!lhItem || lhItem.slot === 'spell') {
      targetSlot = 'leftHand';
    } else {
      // Both hands occupied — displace right hand
      targetSlot = 'rightHand';
    }

    const displaced = [];
    const currentlyWorn = m.equipment[targetSlot];

    // If the target slot holds a bothHands weapon, clear both slots
    if (currentlyWorn?.slot === 'bothHands') {
      displaced.push(currentlyWorn);
      const otherSlot = targetSlot === 'rightHand' ? 'leftHand' : 'rightHand';
      m.equipment[otherSlot] = null;
    } else if (currentlyWorn && currentlyWorn.slot !== 'spell') {
      displaced.push(currentlyWorn);
    }

    const freeSlots = m.inventory.filter(i => i === null).length;
    if (displaced.length > freeSlots) {
      const cell = document.querySelector(`.inv-cell[data-index="${invIndex}"]`);
      if (cell) {
        cell.style.borderColor = '#c04040';
        setTimeout(() => { cell.style.borderColor = ''; }, 400);
      }
      m.inventory[invIndex] = item;
      return;
    }

    m.equipment[targetSlot] = item;
    equippedHandSlot = targetSlot;

    displaced.forEach((d) => {
      const fi = m.inventory.indexOf(null);
      if (fi !== -1) m.inventory[fi] = d.hq ? { name: d.name, slot: d.slot, hq: true } : { name: d.name, slot: d.slot };
    });
  } else if (SLOT_KEYS.includes(item.slot)) {
    // ── Smart ring-slot assignment ──────────────────────────────────────────
    // If the item targets a ring slot but that slot is already occupied and the
    // other ring slot is empty, automatically redirect to the free slot instead.
    // This lets the player fill both ring slots without needing to know slot names.
    const RING_PAIRS = { ring1: 'ring2', ring2: 'ring1' };
    if (item.slot in RING_PAIRS && m.equipment[item.slot] !== null && m.equipment[RING_PAIRS[item.slot]] === null) {
      item = { ...item, slot: RING_PAIRS[item.slot] };
    }

    const displaced = [];
    const currentlyWorn = m.equipment[item.slot];

    // Spells in hands are not real inventory items — just clear them silently.
    // Physical items that were worn go back to inventory.
    if (currentlyWorn && currentlyWorn.slot !== 'spell') {
      displaced.push(currentlyWorn);
    }

    const freeSlots = m.inventory.filter(i => i === null).length;
    if (displaced.length > freeSlots) {
      const cell = document.querySelector(`.inv-cell[data-index="${invIndex}"]`);
      if (cell) {
        cell.style.borderColor = '#c04040';
        setTimeout(() => { cell.style.borderColor = ''; }, 400);
      }
      m.inventory[invIndex] = item;
      return;
    }

    m.equipment[item.slot] = item;
    if (item.slot === 'leftHand' || item.slot === 'rightHand') {
      equippedHandSlot = item.slot;
    }

    displaced.forEach((d) => {
      const fi = m.inventory.indexOf(null);
      if (fi !== -1) m.inventory[fi] = d.hq ? { name: d.name, slot: d.slot, hq: true } : { name: d.name, slot: d.slot };
    });
  } else {
    // This item is not equippable (e.g. loot, potion, or unrecognized slot).
    // Restore it to the inventory so it doesn't disappear.
    m.inventory[invIndex] = item;
    return;
  }

  if (equippedHandSlot) {
    _triggerEquipWeaponCooldown(memberIndex, equippedHandSlot, def);
  }

  if (item.slot === 'relic') {
    playRelicSound();
  } else {
    playItemSound(item.name, item.slot);
  }

  updateEffectiveStats(m);
  renderModal(memberIndex);
  refreshPartyCards();
}

function _learnSpell(memberIndex, invIndex) {
  const m = party[memberIndex];
  const item = m.inventory[invIndex];
  if (!item) return;

  const def = getItemDef(item.name);
  if (!def || def.type !== 'spellbook' || !def.spellName) return;

  // Check INT requirement against effective stats
  const currentInt = m.stats?.intelligence ?? 0;
  if (currentInt < def.requiredInt) {
    showMessage(
      `${m.name} lacks the arcane intellect to decipher this scroll. ` +
      `(Requires ${def.requiredInt} Intelligence — current: ${currentInt})`
    );
    return;
  }

  // Check if the spell is already known
  m.spells = m.spells || [];
  if (m.spells.some(s => s.name === def.spellName)) {
    showMessage(`${m.name} already knows ${def.spellName}!`);
    return;
  }

  // Find the spell definition
  const spellDef = SPELLS.find(s => s.name === def.spellName);
  if (!spellDef) return;

  // Grant the spell
  m.spells.push({ name: spellDef.name, type: spellDef.type, description: spellDef.description, icon: spellDef.icon });

  // Auto-equip into a free hand (when holding a Spellbook) or an empty party-panel action slot
  let equipped = false;
  const hasSpellbook = m.equipment?.ammo && getItemDef(m.equipment.ammo.name)?.isSpellBook;
  if (hasSpellbook) {
    if (!m.equipment.rightHand) {
      m.equipment.rightHand = { name: spellDef.name, slot: 'spell' };
      equipped = true;
    } else if (!m.equipment.leftHand) {
      m.equipment.leftHand = { name: spellDef.name, slot: 'spell' };
      equipped = true;
    }
  }
  if (!equipped && m.equipment) {
    const allSpellSlots = ['leftHand', 'rightHand', ...ACTION_SLOT_KEYS];
    const alreadyEquipped = allSpellSlots.some(k => m.equipment[k]?.name === spellDef.name);
    if (!alreadyEquipped) {
      const emptySlot = findEmptyActionSlot(m, spellDef.type);
      if (emptySlot) {
        m.equipment[emptySlot] = { name: spellDef.name, slot: 'spell' };
      }
    }
  }

  // Consume the scroll
  m.inventory[invIndex] = null;

  playSkillSound('magic');
  showMessage(`${m.name} learns ${def.spellName}!`);

  renderModal(memberIndex);
  refreshPartyCards();

  showInlineHelp('first-spell-learned', {
    text: 'Right click your character\'s <strong>Spellbook</strong> in the equipment panel to manage equipped spells.'
  });
}

/**
 * Moves the item in inventory slot `invIndex` into the member's quickslot `slotIdx`.
 * If the slot is already occupied, the old item is returned to the first free inventory slot.
 */
function _assignQuickslot(memberIndex, slotIdx, invIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty) return;
  const item = m.inventory[invIndex];
  if (!item) return;
  if (!m.quickslots) m.quickslots = [null];
  const displaced = m.quickslots[slotIdx];
  m.quickslots[slotIdx] = item;
  m.inventory[invIndex] = displaced;
  playItemSound(item.name, item.slot);
  renderModal(memberIndex);
  refreshPartyCards();
}

/**
 * Uses the potion (or other consumable) assigned to a party member's quickslot.
 * Searches the member's inventory for the first matching item, applies its effect
 * and removes it. If none found the quickslot is cleared and the player is notified.
 */
export function useQuickslotPotion(memberIndex, slotIdx) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot use items!`);
    return;
  }
  if (!m.quickslots) m.quickslots = [null];
  const item = m.quickslots[slotIdx];
  if (!item) return;

  const itemDef = getItemDef(item.name);
  // Using a non-party potion is an action — breaks Unseen
  if (!itemDef?.partyPotion) {
    breakPartyUnseen(`${m.name} uses an item — the cloak of shadow disperses!`);
  }
  if (_applyPotionEffect(m, item)) {
    m.quickslots[slotIdx] = null;
  }
  refreshPartyCards();
}

// ─────────────────────────────────────────────
//  AMMO ROTATE
// ─────────────────────────────────────────────

/**
 * Swaps the active ammo slot with the alternate ammo (B) slot.
 * No-op (and silent) if neither slot holds anything.
 */
export function rotateAmmo(memberIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return false;
  if (m.ammoB === undefined) m.ammoB = null;
  const active = m.equipment.ammo ?? null;
  if (!active && !m.ammoB) return false;
  m.equipment.ammo = m.ammoB;
  m.ammoB = active;
  updateEffectiveStats(m);
  refreshPartyCards();
  playInventorySortSound();
  // Brief flash on the party-card weapon slots so the player sees the swap landed
  for (const slotId of [`slot-lh-${memberIndex}`, `slot-rh-${memberIndex}`]) {
    const el = document.getElementById(slotId);
    if (!el) continue;
    el.classList.remove('slot-ammo-rotated');
    void el.offsetWidth; // restart animation
    el.classList.add('slot-ammo-rotated');
    setTimeout(() => el.classList.remove('slot-ammo-rotated'), 600);
  }
  return true;
}

/**
 * Assigns the ammo at invIndex to the alternate ammo (B) slot.
 */
function _assignAmmoB(memberIndex, invIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty) return;
  if (m.ammoB === undefined) m.ammoB = null;
  const item = m.inventory[invIndex];
  if (!item) return;
  const def = getItemDef(item.name);
  if (def?.slot !== 'ammo') return;
  if (def && !canUseItemByJob(m, def)) {
    const jobs = Array.isArray(def.job) ? def.job.join('/') : def.job;
    showMessage(`Only ${jobs}s can equip ${item.name}.`);
    return;
  }
  const displaced = m.ammoB;
  const newAmmo = { name: item.name, slot: 'ammo' };
  if (item.hq) newAmmo.hq = true;
  m.ammoB = newAmmo;
  m.inventory[invIndex] = displaced;
  playItemSound(item.name, item.slot);
  renderModal(memberIndex);
  refreshPartyCards();
}

function _applyPotionEffect(m, item) {
  const def = getItemDef(item.name);
  if (!def || def.type !== 'potion') return false;

  // ── Party potions affect all members, not just the user ──────────────────
  if (def.partyPotion) {
    return _applyPartyPotionEffect(m, item, def);
  }

  const rawEffects = [];
  if (def.effect) rawEffects.push(def.effect);
  if (def.effect2) rawEffects.push(def.effect2);
  if (def.effect3) rawEffects.push(def.effect3);

  if (rawEffects.length === 0) return false;

  let effects = rawEffects;
  if (item.hq) {
    effects = rawEffects.map(scaleHqPotionEffect);
    const bonus = getHqEffectBonus(def);
    if (bonus) effects.push(bonus);
  }

  const results = [];
  let mainSound = 'heal';
  const memberIndex = party.indexOf(m);
  let hpRestored = 0, spRestored = 0;

  effects.forEach(eff => {
    const { type, value } = eff;
    switch (type) {
      case 'heal':
      case 'restore-hp': {
        const oldHp = m.hp;
        const newHp = Math.min(m.hpMax, m.hp + (value || 0));
        setHp(m.id, newHp);
        hpRestored += newHp - oldHp;
        results.push(`${Math.round(newHp - oldHp)} HP`);
        mainSound = 'heal';
        break;
      }
      case 'restore-mp': {
        const oldMp = m.mp;
        const newMp = Math.min(m.mpMax, m.mp + (value || 0));
        setMp(m.id, newMp);
        results.push(`${newMp - oldMp} MP`);
        mainSound = 'magic';
        break;
      }
      case 'restore-sp': {
        const oldSp = m.sp;
        const newSp = Math.min(m.spMax ?? 100, m.sp + (value || 0));
        setSp(m.id, newSp);
        spRestored += newSp - oldSp;
        results.push(`${newSp - oldSp} SP`);
        mainSound = 'magic';
        break;
      }
      case 'cure-poison': {
        const hadPoison = (m.activeDebuffs || []).some(d => d.effectId === 'poison');
        m.activeDebuffs = (m.activeDebuffs || []).filter(d => d.effectId !== 'poison');
        results.push(hadPoison ? 'is cured of poison' : 'feels refreshed');
        mainSound = 'cure';
        break;
      }
      case 'stat-boost': {
        const { stats, duration = 60 } = eff;
        if (!stats || Object.keys(stats).length === 0) break;
        if (!m.activeDebuffs) m.activeDebuffs = [];
        const effectId = `_stat_boost_${item.name.replace(/\s+/g, '_')}`;
        const expiresAt = performance.now() + duration * 1000;
        const inlineDef = {
          name: item.name,
          icon: def.icon,
          type: 'buff',
          statModifiers: stats,
          duration,
        };
        const existing = m.activeDebuffs.find(d => d.effectId === effectId);
        if (existing) {
          existing.expiresAt = expiresAt;
          existing.inlineDef = inlineDef;
        } else {
          m.activeDebuffs.push({ effectId, expiresAt, tickAccum: 0, customTickValue: null, inlineDef });
        }
        const STAT_ABBR = { strength: 'STR', dexterity: 'DEX', vitality: 'VIT', intelligence: 'INT', resilience: 'RES' };
        const statParts = Object.entries(stats).map(([s, v]) => `${STAT_ABBR[s] ?? s.toUpperCase()} ${v > 0 ? '+' : ''}${v}`);
        results.push(`${statParts.join(', ')} for ${duration}s`);
        mainSound = 'magic';
        updateEffectiveStats(m);
        break;
      }
    }
  });

  if (results.length === 0) return false;

  if (hpRestored > 0) showMemberHeal(memberIndex, hpRestored);
  if (spRestored > 0) showMemberSpHeal(memberIndex, spRestored);

  const msg = results.some(r => r.includes('HP') || r.includes('MP') || r.includes('SP'))
    ? `restores ${results.join(' and ')}`
    : results.join(' and ');
  addLogEntry({
    time: Date.now(),
    type: 'potion',
    actor: m.name,
    itemName: item.name,
    description: msg,
  });
  playItemSound(item.name, 'potion');
  return true;
}

/**
 * Applies a party-wide potion effect (e.g. Invincibility, Unseen).
 * Applies the status effect to every alive party member simultaneously.
 */
function _applyPartyPotionEffect(m, item, def) {
  const rawEff = def.effect;
  if (!rawEff) return false;
  const eff = item.hq ? scaleHqPotionEffect(rawEff) : rawEff;

  const effectType = eff.type; // 'invincibility' | 'unseen'
  const duration = eff.duration ?? 60;

  // Apply the status effect to all alive party members
  party.forEach(member => {
    if (member.isEmpty || member.isDead) return;
    applyStatusEffect(member.id, effectType, null, duration);
  });

  addLogEntry({
    time: Date.now(),
    type: 'potion',
    actor: m.name,
    itemName: item.name,
    description: effectType,
  });
  playItemSound(item.name, 'potion');
  return true;
}

function _usePotion(memberIndex, invIndex) {
  const m = party[memberIndex];
  if (m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot use items!`);
    return;
  }
  const item = m.inventory[invIndex];
  if (!item) return;
  if (!_applyPotionEffect(m, item)) return;

  // Consume the potion
  m.inventory[invIndex] = null;

  renderModal(memberIndex);
  refreshPartyCards();
}

function _useStanceTome(memberIndex, invIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot use items!`);
    return;
  }
  const item = m.inventory[invIndex];
  if (!item) return;
  const def = getItemDef(item.name);
  if (def?.type !== 'stance-tome' || !def.stanceId) return;

  if (!canUseItemByJob(m, def)) {
    showMessage(`Only ${Array.isArray(def.job) ? def.job.join('/') : def.job}s can study ${def.name}.`);
    return;
  }

  const eligible = getEligibleStances(m);
  if (!eligible.includes(def.stanceId)) {
    showMessage(`${m.name} cannot learn ${def.name}.`);
    return;
  }

  if (!Array.isArray(m.unlockedStances)) m.unlockedStances = [];
  if (m.unlockedStances.includes(def.stanceId)) {
    showMessage(`${m.name} already knows that stance.`);
    return;
  }

  m.unlockedStances.push(def.stanceId);
  const recruit = RECRUITS.find(r => r.name === m.name);
  if (recruit) {
    if (!Array.isArray(recruit.unlockedStances)) recruit.unlockedStances = [];
    if (!recruit.unlockedStances.includes(def.stanceId)) {
      recruit.unlockedStances.push(def.stanceId);
    }
  }

  m.inventory[invIndex] = null;
  playStanceVideo(def.stanceId, m);
  refreshPartyCards();
  renderModal(memberIndex);
}

function _useTrappersManual(memberIndex, invIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot use items!`);
    return;
  }
  const item = m.inventory[invIndex];
  if (!item) return;
  const def = getItemDef(item.name);
  if (def?.type !== 'trapper-manual') return;

  if (!_memberHasLayTrap(m)) {
    showMessage(`${m.name} does not know Lay Trap — the manual is useless to them.`);
    return;
  }

  if (!m.trapConfig) m.trapConfig = { element: 'none', type: 'trap1', progression: 0 };
  if (m.trapConfig.progression == null) m.trapConfig.progression = 0;
  if (m.trapConfig.progression >= TRAP_PROGRESSION_NODES.length) {
    showMessage(`${m.name}'s trap mastery is already at maximum.`);
    return;
  }

  m.trapConfig.progression += 1;
  m.inventory[invIndex] = null;
  const newLevel = m.trapConfig.progression;

  showMessage(`${m.name} has advanced to trapping level ${newLevel}/${TRAP_PROGRESSION_NODES.length}!`);

  const finishManual = () => {
    playSkillSound('magic');
    // Flash the newly-unlocked node and auto-switch to the Trap Config tab so
    // the player can see what they just gained.
    _flashTrapNodeUnlock(memberIndex, newLevel);
    if (activeCharIndex === memberIndex && _activeEquipTab !== 'trapconfig') {
      _switchEquipTab('trapconfig');
    }

    refreshPartyCards();
    renderModal(memberIndex);
    // Force a re-render of the trap-config panel so the highlight shows up
    // even if the cache key happened to match (it won't, but be defensive).
    if (activeCharIndex === memberIndex && _activeEquipTab === 'trapconfig') {
      _renderTrapConfigTab(m, memberIndex, true);
    }
  };

  if (typeof window.playTrapperVideo === 'function') {
    window.playTrapperVideo(finishManual);
  } else {
    finishManual();
  }
}

/**
 * Left-click: equip immediately (also works while holding Shift to compare).
 * Right-click: handled separately by onInventoryCellContextMenu.
 */
function onInventoryCellClick(e) {
  if (activeCharIndex === null) return;
  const invIndex = Number(e.currentTarget.dataset.index);
  const m = party[activeCharIndex];
  if (m.isDead) return;
  const item = m.inventory[invIndex];
  if (!item) return;

  // If the Alchemy Workshop is open, clicking a loot item sends it there immediately.
  if (isAlchemyModalOpen()) {
    const def = getItemDef(item.name);
    if (def?.slot === 'loot') {
      if (addItemToAlchemy(item.name)) {
        consumeItemAt(m, invIndex, 1);
        renderModal(activeCharIndex);
      }
      return;
    }
  }

  const def = getItemDef(item.name);

  if (def?.type && QUICKSLOT_TYPES.includes(def.type)) {
    // Potions stay in inventory — equip them via an action slot (left-click an empty slot on the party panel).
    showMessage(`${item.name} — equip via an action slot on the party panel.`);
    return;
  }

  if (def?.type === 'stance-tome' || def?.type === 'trapper-manual') {
    showMessage(`Right-click ${item.name} to study it.`);
    return;
  }

  if (item.name === 'Gold Coins') {
    const goldVal = def?.value ?? 0;
    addGold(goldVal);
    m.inventory[invIndex] = null;
    renderModal(activeCharIndex);
    return;
  }

  _equipItem(activeCharIndex, invIndex);
}

/** Right-click on an inventory cell → open the context menu. */
function onInventoryCellContextMenu(e) {
  if (activeCharIndex === null) return;
  const invIndex = Number(e.currentTarget.dataset.index);
  const m = party[activeCharIndex];
  if (m.isDead) return;
  if (!m.inventory[invIndex]) return;   // empty cell — no menu

  e.preventDefault();
  hideTooltip();
  _showContextMenu(e.clientX, e.clientY, invIndex);
}

// ─────────────────────────────────────────────
//  CONTEXT MENU
// ─────────────────────────────────────────────

function _showContextMenu(cursorX, cursorY, invIndex) {
  _ctxInvIndex = invIndex;

  const menu = document.getElementById('inv-context-menu');
  const giveList = document.getElementById('inv-ctx-give-list');
  const giveLabel = document.getElementById('inv-ctx-give-label');

  // ── Equip button ──
  const useBtn = document.getElementById('inv-ctx-use');
  const equipBtn = document.getElementById('inv-ctx-equip');
  const learnBtn = document.getElementById('inv-ctx-learn');
  const readBtn = document.getElementById('inv-ctx-read');
  const studyBtn = document.getElementById('inv-ctx-study');
  const m = party[activeCharIndex];
  const item = m.inventory[invIndex];
  const def = item ? getItemDef(item.name) : null;
  const jobOk = def ? canUseItemByJob(m, def) : true;

  // ── Drop button (all inventory items) ──
  const dropBtn = document.getElementById('inv-ctx-drop');
  const alchemyBtn = document.getElementById('inv-ctx-alchemy'); // We need to add this to the HTML

  // Reset all buttons
  if (useBtn) useBtn.style.display = 'none';
  equipBtn.style.display = 'none';
  learnBtn.style.display = 'none';
  if (readBtn) readBtn.style.display = 'none';
  if (studyBtn) studyBtn.style.display = 'none';
  if (dropBtn) dropBtn.style.display = 'none';

  // ── Ammo B equip button ──
  const ammoBBtn = document.getElementById('inv-ctx-equip-ammo-b');
  if (ammoBBtn) ammoBBtn.style.display = 'none';



  // ── Drop button — available for all inventory items ──
  if (dropBtn && item) {
    dropBtn.style.display = 'block';
    dropBtn.onclick = () => {
      _showDropConfirm(activeCharIndex, _ctxInvIndex, item.name);
      _hideContextMenu();
    };
  }

  if (def?.type === 'potion') {
    if (useBtn) {
      useBtn.style.display = 'block';
      useBtn.onclick = () => {
        _usePotion(activeCharIndex, _ctxInvIndex);
        _hideContextMenu();
      };
    }
  } else if (def?.type === 'stance-tome') {
    // Job-restricted: only show Study if this member's job can read the tome.
    if (studyBtn && canUseItemByJob(m, def)) {
      studyBtn.style.display = 'block';
      studyBtn.onclick = () => {
        _useStanceTome(activeCharIndex, _ctxInvIndex);
        _hideContextMenu();
      };
    }
  } else if (def?.type === 'trapper-manual') {
    // Only members with Lay Trap can study a Trapper's Manual.
    if (studyBtn && _memberHasLayTrap(m)) {
      studyBtn.style.display = 'block';
      studyBtn.onclick = () => {
        _useTrappersManual(activeCharIndex, _ctxInvIndex);
        _hideContextMenu();
      };
    }
  } else if (def?.type === 'parchment') {
    if (readBtn) {
      readBtn.style.display = 'block';
      readBtn.onclick = () => {
        _readParchment(activeCharIndex, _ctxInvIndex, def);
        _hideContextMenu();
      };
    }
  } else if (def?.type === 'spellbook') {
    learnBtn.style.display = 'block';
    learnBtn.onclick = () => {
      _learnSpell(activeCharIndex, _ctxInvIndex);
      _hideContextMenu();
    };
  } else if (def?.slot === 'skill') {
    if (jobOk) {
      equipBtn.style.display = 'block';
      equipBtn.onclick = () => {
        _equipItem(activeCharIndex, _ctxInvIndex);
        _hideContextMenu();
      };
    }
  } else if (def?.slot && def.slot !== 'loot' && def.slot !== 'skill' && def.slot !== 'spell' && def.type !== 'spellbook') {
    if (jobOk) {
      equipBtn.style.display = 'block';
      equipBtn.onclick = () => {
        _equipItem(activeCharIndex, _ctxInvIndex);
        _hideContextMenu();
      };
      // Ammo items can also be assigned to the alternate (B) ammo slot
      if (def.slot === 'ammo' && ammoBBtn) {
        ammoBBtn.style.display = 'block';
        ammoBBtn.onclick = () => {
          _assignAmmoB(activeCharIndex, _ctxInvIndex);
          _hideContextMenu();
        };
      }
    }
  } else {
    if (jobOk) {
      equipBtn.style.display = 'block';
      equipBtn.onclick = () => {
        _equipItem(activeCharIndex, _ctxInvIndex);
        _hideContextMenu();
      };
    }
  }

  // ── Alchemy Workshop button ──
  if (alchemyBtn) {
    if (isAlchemyModalOpen() && def?.slot === 'loot') {
      alchemyBtn.style.display = 'block';
      alchemyBtn.onclick = () => {
        const m = party[activeCharIndex];
        const item = m.inventory[_ctxInvIndex];
        if (item) {
          if (addItemToAlchemy(item.name)) {
            consumeItemAt(m, _ctxInvIndex, 1);
            renderModal(activeCharIndex);
          }
        }
        _hideContextMenu();
      };
    } else {
      alchemyBtn.style.display = 'none';
    }
  }

  // ── Give-to list ──
  giveList.innerHTML = '';
  const targets = party.filter((p, i) => i !== activeCharIndex && !p.isEmpty);

  if (targets.length === 0) {
    giveLabel.style.display = 'none';
    const none = document.createElement('div');
    none.className = 'inv-ctx-no-targets';
    none.textContent = 'No other party members';
    giveList.appendChild(none);
  } else {
    giveLabel.style.display = '';
    targets.forEach((target) => {
      const targetIdx = party.indexOf(target);
      const row = document.createElement('div');
      row.className = 'inv-ctx-give-item' + (target.isDead ? ' dead' : '');

      // Small portrait (drawPortrait already renders a skull when isDead)
      const canvas = document.createElement('canvas');
      canvas.width = 26;
      canvas.height = 26;
      drawPortrait(canvas, target);

      const nameSpan = document.createElement('span');
      nameSpan.textContent = target.name;

      row.appendChild(canvas);
      row.appendChild(nameSpan);
      if (!target.isDead) {
        row.addEventListener('click', () => {
          transferItem(activeCharIndex, targetIdx, _ctxInvIndex);
          _hideContextMenu();
        });
      }
      giveList.appendChild(row);
    });
  }

  // ── Position near cursor, flip if near viewport edges ──
  menu.classList.remove('inv-ctx-hidden');
  const mw = menu.offsetWidth || 180;
  const mh = menu.offsetHeight || 130;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let x = cursorX + 6;
  let y = cursorY + 4;
  if (x + mw > vw - 8) x = cursorX - mw - 6;
  if (y + mh > vh - 8) y = cursorY - mh - 4;
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
}

function _hideContextMenu() {
  document.getElementById('inv-context-menu').classList.add('inv-ctx-hidden');
  _ctxInvIndex = null;
}

// ─────────────────────────────────────────────
//  ACTION SLOT TYPE HELPERS
// ─────────────────────────────────────────────

const ACTION_SLOT_KEYS = ['skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6'];
const SLOT_TYPE_ORDER = ['any', 'potion', 'skill', 'direct-damage', 'healing', 'buff', 'debuff'];
const SLOT_TYPE_LABELS = {
  'any': 'Any',
  'potion': 'Potion',
  'skill': 'Skill',
  'direct-damage': 'Direct Damage',
  'healing': 'Healing',
  'buff': 'Buff',
  'debuff': 'Debuff',
};

function _isSkillSlot(slotKey) {
  return ACTION_SLOT_KEYS.includes(slotKey);
}

// Defensive: older saves don't have actionSlotTypes since extendPartyData
// doesn't re-run after load. Initialize lazily on first access.
function _ensureActionSlotTypes(m) {
  if (!m.actionSlotTypes) m.actionSlotTypes = {};
  for (const sk of ACTION_SLOT_KEYS) {
    if (!m.actionSlotTypes[sk]) m.actionSlotTypes[sk] = 'any';
  }
}

// Classify a currently-equipped action-slot item into a kind for filtering
// purposes. Returns 'potion' | 'skill' | 'spell-<type>' | null.
function _classifySlotItem(item) {
  if (!item) return null;
  if (getItemDef(item.name)?.type === 'potion') return 'potion';
  if (item.slot === 'spell') {
    const def = SPELLS.find(s => s.name === item.name);
    return 'spell-' + (def?.type ?? 'direct-damage');
  }
  return 'skill';
}

// Resolve an effective slot-type filter: prefer the currently-equipped item's
// kind, otherwise fall back to the slot's stored type.
function _resolveSlotFilter(m, slotKey) {
  _ensureActionSlotTypes(m);
  const current = m.equipment?.[slotKey];
  if (current) {
    const kind = _classifySlotItem(current);
    if (kind === 'potion') return 'potion';
    if (kind === 'skill') return 'skill';
    if (kind?.startsWith('spell-')) return kind.slice('spell-'.length); // sub-type
  }
  return m.actionSlotTypes[slotKey] ?? 'any';
}

function _filteredPotions(m) {
  return (m.inventory || [])
    .filter(it => it && getItemDef(it.name)?.type === 'potion')
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
}

function _filteredSkills(m) {
  return (m.skills || [])
    .filter(s => !SKILLS_DATA[s.name]?.isPassive)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
}

function _filteredSpellsByType(m, spellType /* null = all */) {
  return (m.spells || [])
    .filter(s => spellType == null || (SPELLS.find(x => x.name === s.name)?.type === spellType))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Returns equipped item back to inventory if it's a potion (skills/spells
// just clear). Used when changing a slot's allowed type strands an item.
function _evictSlotItem(m, slotKey) {
  const existing = m.equipment?.[slotKey];
  if (!existing) return true;
  if (getItemDef(existing.name)?.type === 'potion') {
    const free = m.inventory.indexOf(null);
    if (free === -1) {
      showMessage('Inventory full — cannot change slot type!');
      return false;
    }
    m.inventory[free] = existing;
  }
  m.equipment[slotKey] = null;
  return true;
}

// ─────────────────────────────────────────────
//  SKILL / SPELL SWITCH MENU
// ─────────────────────────────────────────────

function _showSkillSwitchMenu(x, y, memberIndex, mode, hand = null) {
  const m = party[memberIndex];
  if (!m || m.isEmpty) return;

  let items;
  if (mode === 'unified') {
    // Combined list: non-passive skills + all spells
    const skills = (m.skills || []).filter(s => !SKILLS_DATA[s.name]?.isPassive);
    const spells = m.spells || [];
    items = [...skills, ...spells];
  } else if (mode === 'skill') {
    items = (m.skills || []).filter(s => !SKILLS_DATA[s.name]?.isPassive);
  } else {
    items = m.spells || [];
  }

  const targetSlot = hand ?? 'skill';
  const occupied = hand ? !!m.equipment?.[targetSlot] : false;
  // Show menu only if there are items to switch to, or if slot is occupied (for Clear Slot)
  if (!items.length && !occupied) return;

  _skillSwMenuCtx = { memberIndex, mode, hand };

  const menu = document.getElementById('skill-switch-menu');
  menu.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'skill-sw-header';
  header.textContent = mode === 'unified' ? 'Equip Skill / Spell' : (mode === 'skill' ? 'Switch Skill' : 'Switch Spell');
  menu.appendChild(header);

  // Clear Slot option — shown when the slot has something in it
  if (occupied) {
    const clearRow = document.createElement('div');
    clearRow.className = 'skill-sw-item skill-sw-clear';
    const clearSpan = document.createElement('span');
    clearSpan.textContent = '✕  Clear Slot';
    clearRow.appendChild(clearSpan);
    clearRow.addEventListener('click', () => {
      const ctx = _skillSwMenuCtx;
      if (!ctx) return;
      const member = party[ctx.memberIndex];
      if (!member) return;
      const slot = ctx.hand ?? 'skill';
      const existing = member.equipment[slot];
      if (existing) {
        // If it's a potion, return to inventory
        if (getItemDef(existing.name)?.type === 'potion') {
          const freeSlot = member.inventory.indexOf(null);
          if (freeSlot !== -1) {
            member.inventory[freeSlot] = existing;
          } else {
            showMessage('Inventory full — cannot clear slot!');
            _hideSkillSwitchMenu();
            return;
          }
        }
        member.equipment[slot] = null;
        refreshPartyCards();
      }
      _hideSkillSwitchMenu();
    });
    menu.appendChild(clearRow);
    if (items.length) {
      const div = document.createElement('div');
      div.className = 'skill-sw-divider';
      menu.appendChild(div);
    }
  }

  const currentName = (mode === 'unified' || mode === 'skill')
    ? m.equipment?.[targetSlot]?.name
    : (hand ? m.equipment?.[hand]?.name : null);

  items.forEach(item => {
    const isActive = item.name === currentName;
    const row = document.createElement('div');
    row.className = 'skill-sw-item' + (isActive ? ' skill-sw-active' : '');

    if (item.icon) {
      const img = document.createElement('img');
      img.src = asset(item.icon);
      img.alt = item.name;
      row.appendChild(img);
    }

    const nameSpan = document.createElement('span');
    nameSpan.textContent = item.name;
    row.appendChild(nameSpan);

    if (isActive) {
      const check = document.createElement('span');
      check.className = 'skill-sw-check';
      check.textContent = '✓';
      row.appendChild(check);
    }

    row.addEventListener('click', () => {
      if (mode === 'unified') {
        const isSpell = m.spells?.some(s => s.name === item.name);
        const slot = _skillSwMenuCtx.hand ?? 'skill';
        // If replacing a potion, return it to inventory first
        const prev = m.equipment[slot];
        if (prev && getItemDef(prev.name)?.type === 'potion') {
          const freeSlot = m.inventory.indexOf(null);
          if (freeSlot !== -1) m.inventory[freeSlot] = prev;
        }
        m.equipment[slot] = isSpell
          ? { name: item.name, slot: 'spell' }
          : { name: item.name, slot: 'skill', icon: item.icon };
        if (isSpell) playItemSound('spell-assigned');
      } else if (mode === 'skill') {
        const slot = _skillSwMenuCtx.hand ?? 'skill';
        m.equipment[slot] = { name: item.name, slot: 'skill', icon: item.icon };
      } else {
        // Equip the selected spell directly into the hand that was right-clicked
        const targetHand = _skillSwMenuCtx.hand;
        if (targetHand && m.equipment) {
          m.equipment[targetHand] = { name: item.name, slot: 'spell' };
          playItemSound('spell-assigned');
        }
      }
      refreshPartyCards();
      _hideSkillSwitchMenu();
    });

    menu.appendChild(row);
  });

  // Show then position (needs to be visible to measure size)
  menu.classList.remove('skill-sw-hidden');
  const menuRect = menu.getBoundingClientRect();
  let left = x;
  let top = y;
  if (left + menuRect.width > window.innerWidth) left = window.innerWidth - menuRect.width - 8;
  if (top + menuRect.height > window.innerHeight) top = window.innerHeight - menuRect.height - 8;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

function _hideSkillSwitchMenu() {
  const menu = document.getElementById('skill-switch-menu');
  menu.classList.add('skill-sw-hidden');
  menu.classList.remove('skill-sw-no-header');
  _skillSwMenuCtx = null;
}

// Right-click on an action slot — popover (no title bar) filtered by either
// the currently-equipped item's kind, or the slot's allowed type if empty.
function _showActionSlotContextMenu(x, y, memberIndex, slotKey) {
  const m = party[memberIndex];
  if (!m || m.isEmpty) return;
  const current = m.equipment?.[slotKey];
  const filter = _resolveSlotFilter(m, slotKey);

  // Build sections based on filter
  const sections = []; // [{label, items, kind}]
  if (filter === 'any') {
    const potions = _filteredPotions(m);
    const skills = _filteredSkills(m);
    if (potions.length) sections.push({ label: 'Potions', items: potions, kind: 'potion' });
    if (skills.length) sections.push({ label: 'Skills', items: skills, kind: 'skill' });
    for (const t of ['direct-damage', 'healing', 'buff', 'debuff']) {
      const spells = _filteredSpellsByType(m, t);
      if (spells.length) sections.push({ label: SLOT_TYPE_LABELS[t], items: spells, kind: 'spell' });
    }
  } else if (filter === 'potion') {
    const items = _filteredPotions(m);
    if (items.length) sections.push({ label: 'Potions', items, kind: 'potion' });
  } else if (filter === 'skill') {
    const items = _filteredSkills(m);
    if (items.length) sections.push({ label: 'Skills', items, kind: 'skill' });
  } else {
    // spell sub-type
    const items = _filteredSpellsByType(m, filter);
    if (items.length) sections.push({ label: SLOT_TYPE_LABELS[filter] ?? filter, items, kind: 'spell' });
  }

  if (!sections.length && !current) return;

  _skillSwMenuCtx = { memberIndex, mode: 'actionSlot', hand: slotKey };
  const menu = document.getElementById('skill-switch-menu');
  menu.innerHTML = '';
  menu.classList.add('skill-sw-no-header');

  // Clear Slot — when there's something to clear
  if (current) {
    const clearRow = document.createElement('div');
    clearRow.className = 'skill-sw-item skill-sw-clear';
    const span = document.createElement('span');
    span.textContent = '✕  Clear Slot';
    clearRow.appendChild(span);
    clearRow.addEventListener('click', () => {
      const ctx = _skillSwMenuCtx;
      if (!ctx) return;
      const member = party[ctx.memberIndex];
      if (!member) return;
      if (_evictSlotItem(member, ctx.hand)) refreshPartyCards();
      _hideSkillSwitchMenu();
    });
    menu.appendChild(clearRow);
    if (sections.length) {
      const div = document.createElement('div');
      div.className = 'skill-sw-divider';
      menu.appendChild(div);
    }
  }

  const currentName = current?.name;
  let firstSection = true;
  for (const section of sections) {
    if (!firstSection) {
      const div = document.createElement('div');
      div.className = 'skill-sw-divider';
      menu.appendChild(div);
    }
    firstSection = false;
    if (filter === 'any') {
      const hdr = document.createElement('div');
      hdr.className = 'skill-sw-section-header';
      hdr.textContent = section.label;
      menu.appendChild(hdr);
    }
    for (const item of section.items) {
      const isActive = item.name === currentName;
      const row = document.createElement('div');
      row.className = 'skill-sw-item' + (isActive ? ' skill-sw-active' : '');
      if (item.icon) {
        const img = document.createElement('img');
        img.src = asset(item.icon);
        img.alt = item.name;
        row.appendChild(img);
      }
      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.name;
      row.appendChild(nameSpan);
      if (isActive) {
        const check = document.createElement('span');
        check.className = 'skill-sw-check';
        check.textContent = '✓';
        row.appendChild(check);
      }
      const kind = section.kind;
      row.addEventListener('click', () => {
        const ctx = _skillSwMenuCtx;
        if (!ctx) return;
        const member = party[ctx.memberIndex];
        if (!member) return;
        const slot = ctx.hand;
        if (kind === 'potion') {
          const invIdx = member.inventory.findIndex(inv => inv && inv.name === item.name);
          if (invIdx === -1) { _hideSkillSwitchMenu(); return; }
          const displaced = member.equipment[slot];
          member.equipment[slot] = item;
          if (displaced && getItemDef(displaced.name)?.type === 'potion') {
            member.inventory[invIdx] = displaced;
          } else {
            member.inventory[invIdx] = null;
          }
        } else if (kind === 'spell') {
          const prev = member.equipment[slot];
          if (prev && getItemDef(prev.name)?.type === 'potion') {
            const free = member.inventory.indexOf(null);
            if (free !== -1) member.inventory[free] = prev;
          }
          member.equipment[slot] = { name: item.name, slot: 'spell' };
          playItemSound('spell-assigned');
        } else {
          // skill
          const prev = member.equipment[slot];
          if (prev && getItemDef(prev.name)?.type === 'potion') {
            const free = member.inventory.indexOf(null);
            if (free !== -1) member.inventory[free] = prev;
          }
          member.equipment[slot] = { name: item.name, slot: 'skill', icon: item.icon };
        }
        refreshPartyCards();
        _hideSkillSwitchMenu();
      });
      menu.appendChild(row);
    }
  }

  menu.classList.remove('skill-sw-hidden');
  const menuRect = menu.getBoundingClientRect();
  let left = x;
  let top = y;
  if (left + menuRect.width > window.innerWidth) left = window.innerWidth - menuRect.width - 8;
  if (top + menuRect.height > window.innerHeight) top = window.innerHeight - menuRect.height - 8;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

// Clicking a body slot with an item → move it to first free inventory cell
// For bothHands items, both hand slots are cleared with one inventory entry.
function onPaperdollSlotClick(e) {
  if (activeCharIndex === null) return;
  const key = e.currentTarget.dataset.slot;
  const m = party[activeCharIndex];
  if (m.isDead) return;
  const item = m.equipment[key];
  if (!item) return; // empty slot — nothing to do

  // Spells are learned abilities placed in hands — clear the slot without returning to inventory
  if (item.slot === 'spell') {
    m.equipment[key] = null;
    updateEffectiveStats(m);
    renderModal(activeCharIndex);
    return;
  }

  // Skills are learned abilities, not carried items — just clear the slot
  if (key === 'skill') {
    m.equipment.skill = null;
    renderModal(activeCharIndex);
    refreshPartyCards();
    return;
  }

  const displaced = [item];
  let otherSlotCleared = null;

  if (item.slot === 'bothHands') {
    otherSlotCleared = key === 'leftHand' ? 'rightHand' : 'leftHand';
  }

  const freeSlots = m.inventory.filter(i => i === null).length;
  if (displaced.length > freeSlots) {
    e.currentTarget.style.borderColor = '#c04040';
    setTimeout(() => { e.currentTarget.style.borderColor = ''; }, 400);
    return;
  }

  if (otherSlotCleared) m.equipment[otherSlotCleared] = null;
  m.equipment[key] = null;

  displaced.forEach(d => {
    const fi = m.inventory.indexOf(null);
    if (fi !== -1) m.inventory[fi] = d.hq ? { name: d.name, slot: d.slot, hq: true } : { name: d.name, slot: d.slot };
  });

  if (item.slot === 'relic') {
    playRelicSound();
  } else {
    playItemSound(item.name, item.slot);
  }

  updateEffectiveStats(m);
  renderModal(activeCharIndex);
}

function onPaperdollSlotContextMenu(e) {
  if (activeCharIndex === null) return;
  const key = e.currentTarget.dataset.slot;
  const m = party[activeCharIndex];
  const item = m.equipment[key];
  if (!item) return;

  const def = getItemDef(item.name);
  if (key === 'ammo' && def?.isSpellBook) {
    e.preventDefault();
    hideTooltip();
    _openSpellSelectionModal(activeCharIndex);
  }
}

// ─────────────────────────────────────────────
//  OPEN / CLOSE
// ─────────────────────────────────────────────
function openModal(memberIndex, tab = null) {
  if (activeCharDevIndex !== null) closeCharDevModal();
  const wasOpen = activeCharIndex !== null;
  activeCharIndex = memberIndex;
  hideTooltip();
  document.getElementById('equip-overlay').classList.remove('equip-hidden');
  if (!wasOpen) {
    buildPartyBar(memberIndex);
    _wireEquipTabs();
    _switchEquipTab(tab ?? 'inventory');
  } else if (tab) {
    _switchEquipTab(tab);
  }
  renderModal(memberIndex);

  showInlineHelp('first-inventory-open', {
    text: '<strong>Left click</strong> items to equip or unequip them. <strong>Right click</strong> items for further actions such as drink or learn.'
  });
}

function closeModal() {
  hideTooltip();
  document.getElementById('equip-overlay').classList.add('equip-hidden');
  document.getElementById('spell-selection-overlay').classList.add('spell-sel-hidden');
  activeCharIndex = null;
  // Sync party card HUD to reflect any equipment changes (weapons, torch, etc.)
  refreshPartyCards();
}

export function refreshEquipmentModal() {
  if (activeCharIndex !== null) renderModal(activeCharIndex);
}

// ─────────────────────────────────────────────
//  DROP CONFIRMATION
// ─────────────────────────────────────────────
let _dropPendingCharIndex = null;
let _dropPendingInvIndex = null;

function _showDropConfirm(charIndex, invIndex, itemName) {
  _dropPendingCharIndex = charIndex;
  _dropPendingInvIndex = invIndex;
  const item = party[charIndex]?.inventory?.[invIndex];
  const count = itemCount(item);
  const label = count > 1 ? `${itemName} ×${count}` : itemName;
  document.getElementById('drop-confirm-item-name').textContent = label;
  document.getElementById('drop-confirm-overlay').classList.remove('chest-hidden');
}

function _hideDropConfirm() {
  document.getElementById('drop-confirm-overlay').classList.add('chest-hidden');
  _dropPendingCharIndex = null;
  _dropPendingInvIndex = null;
}

function _confirmDrop() {
  if (_dropPendingCharIndex === null || _dropPendingInvIndex === null) return;
  const dropItem = party[_dropPendingCharIndex]?.inventory[_dropPendingInvIndex];
  if (dropItem) {
    party[_dropPendingCharIndex].inventory[_dropPendingInvIndex] = null;
    addLogEntry({ type: 'item', subtype: 'drop', itemName: dropItem.name, time: Date.now() });
    playItemSound(dropItem.name, dropItem.slot);
    renderModal(_dropPendingCharIndex);
  }
  _hideDropConfirm();
}

// ─────────────────────────────────────────────
//  CHARACTER DEVELOPMENT MODAL
// ─────────────────────────────────────────────
export function openCharDevModal(memberIndex) {
  openModal(memberIndex, 'skilltree');
}

export function closeCharDevModal() {
  closeModal();
}

function renderCharDevModal(memberIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty) return;

  // Reset detail panel to blank state when switching members
  const detailName = document.getElementById('cd-detail-name');
  const detailAction = document.getElementById('cd-detail-action');
  const detailDesc = document.getElementById('cd-detail-desc');
  const detailPotency = document.getElementById('cd-detail-potency');
  if (detailName) detailName.textContent = 'Select a node';
  if (detailAction) detailAction.textContent = '';
  if (detailDesc) detailDesc.textContent = '';
  if (detailPotency) detailPotency.textContent = '';
  _setDetailIcon(null);

  // Portrait in the identity card
  const portraitCanvas = document.getElementById('cd-char-portrait');
  if (portraitCanvas) drawPortrait(portraitCanvas, m);


  const nameEl = document.getElementById('char-dev-char-name');
  if (nameEl) nameEl.textContent = m.name;

  // ── Prev/Next button state — disable if only one party member ──
  const nonEmpty = party.filter(p => !p.isEmpty).length;
  const prevBtn = document.getElementById('char-dev-prev');
  const nextBtn = document.getElementById('char-dev-next');
  if (prevBtn) prevBtn.disabled = nonEmpty <= 1;
  if (nextBtn) nextBtn.disabled = nonEmpty <= 1;

  // ── Level label (left panel identity card) ──
  const levelLabel = document.getElementById('cd-level-label');
  if (levelLabel) levelLabel.textContent = `Level ${m.level ?? 0}`;


  const pending = (m.pendingNodePicks ?? 0) > 0;

  // ── Pending node picks indicator ──
  const pointsRow = document.getElementById('cd-stat-points-row');
  if (pointsRow) {
    pointsRow.style.display = pending ? '' : 'none';
    const pointsEl = document.getElementById('cd-stat-points-remaining');
    if (pointsEl) {
      const picks = m.pendingNodePicks ?? 0;
      pointsEl.textContent = picks === 1 ? '1 node pick available' : `${picks} node picks available`;
    }
  }

  // ── Render Stat values (read-only) ──
  const base = m.baseStats ?? m.stats ?? {};
  const bonuses = m.statBonuses ?? {};
  ['strength', 'dexterity', 'vitality', 'intelligence', 'resilience'].forEach(key => {
    const valEl = document.getElementById(`cd-stat-${key}`);
    const totalVal = (base[key] ?? 0) + (bonuses[key] ?? 0);
    if (valEl) valEl.textContent = totalVal;
  });

  // ── Render Learned Skills (all skills, single row, newest on left) ──
  const cdSkillsEl = document.getElementById('cd-char-skills');
  if (cdSkillsEl) {
    cdSkillsEl.innerHTML = '';
    const skills = m.skills ?? [];

    if (skills.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'skill-empty';
      empty.textContent = 'No skills learned yet.';
      cdSkillsEl.appendChild(empty);
    } else {
      skills.forEach(skill => {
        const card = document.createElement('div');
        card.className = 'skill-card skill-card--learned';
        renderItemIcon(skill, card);
        attachTooltipListeners(card, () => {
          const potency = _formatSkillPotency(skill.name, m);
          return { ...skill, isSkill: true, potency };
        }, true);
        card.addEventListener('click', () => _showSkillDetail(skill, m, card));
        cdSkillsEl.appendChild(card);
      });
    }
  }

  // ── Skill Tree ──
  const treeContainer = document.getElementById('cd-skill-tree-container');
  if (treeContainer) {
    renderSkillTree(m, treeContainer, (node) => {
      _showNodeDetail(node, m);
      // Update confirm button state
      const confirmBtn = document.getElementById('char-dev-confirm');
      if (confirmBtn && pending) {
        confirmBtn.disabled = !m.pendingNodeChoice;
        confirmBtn.title = m.pendingNodeChoice ? '' : 'Select a node first';
      }
    });
  }

  // ── Stances tab ──
  _renderStancesTab(m, memberIndex);
  _wireCharDevTabs();

  // ── Confirm footer: visible only in level-up mode ──
  const footer = document.getElementById('char-dev-footer');
  const confirmBtn = document.getElementById('char-dev-confirm');
  if (footer) footer.style.display = pending ? 'flex' : 'none';
  if (confirmBtn && pending) {
    confirmBtn.disabled = !m.pendingNodeChoice;
    confirmBtn.title = m.pendingNodeChoice ? '' : 'Select a node first';
  }
}

let _cdTabsWired = false;
function _wireCharDevTabs() {
  if (_cdTabsWired) return;
  _cdTabsWired = true;
  document.querySelectorAll('#cd-tab-bar .cd-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.cdTab;
      document.querySelectorAll('#cd-tab-bar .cd-tab').forEach(b => {
        b.classList.toggle('cd-tab--active', b === btn);
      });
      const tree = document.getElementById('cd-skill-tree-container');
      const stances = document.getElementById('cd-stances-container');
      if (tree) tree.classList.toggle('cd-tab-hidden', tab !== 'tree');
      if (stances) stances.classList.toggle('cd-tab-hidden', tab !== 'stances');
    });
  });
}

// ─────────────────────────────────────────────
//  INVENTORY MODAL TABS
// ─────────────────────────────────────────────
function _wireEquipTabs() {
  if (_equipTabsWired) return;
  _equipTabsWired = true;
  const bar = document.getElementById('equip-tab-bar');
  if (!bar) return;
  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('.equip-tab');
    if (!btn || !bar.contains(btn)) return;
    _switchEquipTab(btn.dataset.equipTab);
  });
}

function _switchEquipTab(tab) {
  _activeEquipTab = tab;
  document.querySelectorAll('#equip-tab-bar .equip-tab').forEach(btn => {
    btn.classList.toggle('equip-tab--active', btn.dataset.equipTab === tab);
  });
  const inventory = document.getElementById('equip-body');
  const stats = document.getElementById('equip-stats-panel');
  const skilltree = document.getElementById('equip-skilltree-panel');
  const stances = document.getElementById('equip-stances-panel');
  const trapconfig = document.getElementById('equip-trapconfig-panel');
  if (inventory) inventory.classList.toggle('equip-tab-panel--hidden', tab !== 'inventory');
  if (stats) stats.classList.toggle('equip-tab-panel--hidden', tab !== 'stats');
  if (skilltree) skilltree.classList.toggle('equip-tab-panel--hidden', tab !== 'skilltree');
  if (stances) stances.classList.toggle('equip-tab-panel--hidden', tab !== 'stances');
  if (trapconfig) trapconfig.classList.toggle('equip-tab-panel--hidden', tab !== 'trapconfig');

  if (activeCharIndex !== null) {
    const m = party[activeCharIndex];
    if (tab === 'stats') _renderStatsTab(m, activeCharIndex);
    else if (tab === 'skilltree') _renderSkillTreeTab(m, activeCharIndex);
    else if (tab === 'stances') _renderStancesTab(m, activeCharIndex);
    else if (tab === 'trapconfig') _renderTrapConfigTab(m, activeCharIndex);
  }
}

// ─────────────────────────────────────────────
//  STATS TAB
// ─────────────────────────────────────────────
function _renderStatsTab(m, _memberIndex) {
  const body = document.getElementById('equip-stats-body');
  if (!body || !m || m.isEmpty) { if (body) body.innerHTML = ''; return; }

  const fmtPct = (v) => `${Math.round(v * 100)}%`;
  const sign = (v) => (v >= 0 ? '+' : '');

  // ── Core attributes (eff vs base coloring) ──
  const effStats = getEffectiveStats(m);
  const STAT_KEYS = [
    ['strength', 'Strength'],
    ['dexterity', 'Dexterity'],
    ['vitality', 'Vitality'],
    ['intelligence', 'Intelligence'],
    ['resilience', 'Resilience'],
  ];
  const attrRows = STAT_KEYS.map(([key, label]) => {
    const baseVal = m.stats?.[key] ?? 0;
    const effVal = effStats[key] ?? 0;
    const color = effVal > baseVal ? '#60c060' : (effVal < baseVal ? '#c06060' : '');
    return `<div class="stat-row"><span class="stat-name">${label}</span><span class="stat-value" style="color:${color};">${effVal}</span></div>`;
  }).join('');

  // ── Vitals ──
  const carry = getMemberCarryWeight(m);
  const maxCarry = getMemberMaxCarry(m);
  const encLvl = getMemberEncumbranceLevel(m);
  const encLabel = encLvl === 'overloaded' ? 'Overloaded' : (encLvl === 'heavy' ? 'Heavy' : 'Normal');
  const encColor = encLvl === 'overloaded' ? '#ff5050' : (encLvl === 'heavy' ? '#e0c040' : '');
  const vitalsRows = `
    <div class="stat-row"><span class="stat-name">HP</span><span class="stat-value">${Math.ceil(m.hp)} / ${m.hpMax}</span></div>
    <div class="stat-row"><span class="stat-name">MP</span><span class="stat-value">${Math.ceil(m.mp)} / ${m.mpMax}</span></div>
    <div class="stat-row"><span class="stat-name">SP</span><span class="stat-value">${Math.ceil(m.sp ?? 100)} / ${m.spMax ?? 100}</span></div>
    <div class="stat-row"><span class="stat-name">Carry Weight</span><span class="stat-value">${carry.toFixed(1)} / ${maxCarry.toFixed(1)} kg</span></div>
    <div class="stat-row"><span class="stat-name">Encumbrance</span><span class="stat-value" style="color:${encColor};">${encLabel}</span></div>
  `;

  // ── Defence ──
  let totalDef = 0;
  const counted = new Set();
  let hasShield = false;
  let shieldBlockChance = 0;
  let leftBlock = 0, rightBlock = 0;
  Object.entries(m.equipment ?? {}).forEach(([slot, item]) => {
    if (item && !counted.has(item)) {
      counted.add(item);
      const def = getItemDef(item.name);
      if (def?.defence) totalDef += def.defence;
      if (item.hq) totalDef += getHqDefenceBonus(def);
      if (def?.weaponType === 'shield') hasShield = true;
      if (def?.weaponType === 'shield' || def?.blockChance) {
        if (slot === 'leftHand') leftBlock = def?.blockChance ?? 0;
        if (slot === 'rightHand') rightBlock = def?.blockChance ?? 0;
      }
    }
  });
  let shieldMasterDef = 0;
  let shieldMasterBlockBonus = 0;
  if (m.skills?.length) {
    m.skills.forEach(skill => {
      const name = typeof skill === 'string' ? skill : skill.name;
      const skillDef = SKILLS_DATA[name];
      if (skillDef?.isPassive && skillDef.effectType === 'shieldMasterBonus' && hasShield) {
        shieldMasterDef += skillDef.defenceBonus ?? 0;
        shieldMasterBlockBonus += skillDef.blockChanceBonus ?? 0;
      }
    });
  }
  totalDef += shieldMasterDef;
  const rampart = skillsState.rampart;
  if (rampart?.active && rampart.actorName === m.name && performance.now() < rampart.expiresAt) {
    totalDef = Math.round(totalDef * (rampart.magnitude || 2));
  }
  shieldBlockChance = Math.max(leftBlock, rightBlock)
    + shieldMasterBlockBonus
    + (m.skillBonuses?.['blockChance'] ?? 0)
    + (hasShield ? (m.skillBonuses?.['shieldBlock'] ?? 0) : 0);
  const dodgeChance = getPlayerDodgeChance(m);

  const defenceRows = `
    <div class="stat-row"><span class="stat-name">Defence</span><span class="stat-value" style="color:#fff;font-weight:bold;">${totalDef}</span></div>
    <div class="stat-row"><span class="stat-name">Shield Block</span><span class="stat-value">${shieldBlockChance > 0 ? Math.round(shieldBlockChance) + '%' : '—'}</span></div>
    <div class="stat-row"><span class="stat-name">Dodge</span><span class="stat-value">${dodgeChance > 0 ? fmtPct(dodgeChance) : '—'}</span></div>
  `;

  // ── Offence ──
  const physCrit = CRIT_CHANCE + getDexCritChanceBonus(m) + getCritChanceBonus(m)
    + (m.skillBonuses?.['critChance'] ?? 0)
    + (m.skillBonuses?.['critChanceBonus'] ?? 0);
  const spellCrit = physCrit + getSpellCritChanceBonus(m);
  const bowDmg = m.skillBonuses?.['bowDamage'] ?? 0;
  const trapDmg = m.skillBonuses?.['trapDamage'] ?? 0;
  const offenceRows = `
    <div class="stat-row"><span class="stat-name">Crit Chance (physical)</span><span class="stat-value">${fmtPct(physCrit)}</span></div>
    <div class="stat-row"><span class="stat-name">Crit Chance (spell)</span><span class="stat-value">${fmtPct(spellCrit)}</span></div>
    <div class="stat-row"><span class="stat-name">Crit Damage</span><span class="stat-value">×${CRIT_MULTIPLIER}</span></div>
    ${bowDmg ? `<div class="stat-row"><span class="stat-name">Bow Damage Bonus</span><span class="stat-value">${sign(bowDmg)}${bowDmg}</span></div>` : ''}
    ${trapDmg ? `<div class="stat-row"><span class="stat-name">Trap Damage Bonus</span><span class="stat-value">${sign(trapDmg)}${trapDmg}</span></div>` : ''}
  `;

  // ── Elemental resistances ──
  const elemResist = getEffectiveElementalResistances(m);
  const elemRows = ELEMENT_IDS.map(id => {
    const def = ELEMENTS[id];
    const value = elemResist[id] ?? 0;
    const pct = Math.round(value * 100);
    const valueColor = pct > 0 ? def.color : (pct < 0 ? '#e84a1f' : '#5a4a30');
    return `<div class="stat-row"><span class="stat-name"><span style="color:${def.color};">${def.symbol}</span> ${def.name}</span><span class="stat-value" style="color:${valueColor};">${pct}%</span></div>`;
  }).join('');

  // ── Status resistances ──
  const resistances = m.statusResistances || {};
  const statusEntries = Object.entries(resistances).filter(([, v]) => v > 0);
  const statusRows = statusEntries.length
    ? statusEntries.map(([effectId, value]) => {
        const def = STATUS_EFFECT_DEFS[effectId];
        const name = def?.name ?? effectId;
        return `<div class="stat-row"><span class="stat-name">Resist ${name}</span><span class="stat-value">${Math.round(value * 100)}%</span></div>`;
      }).join('')
    : `<div class="stat-row" style="opacity:0.6;"><span class="stat-name">None</span><span class="stat-value"></span></div>`;

  // ── Regeneration ──
  const relic = m.equipment?.relic;
  const relicDef = relic ? getItemDef(relic.name) : null;
  const hpRegen = relicDef?.hpRegen;
  const arCount = m.skills?.filter(s => (typeof s === 'string' ? s : s.name) === 'Arcane Reservoir').length ?? 0;
  const mpInterval = arCount >= 3 ? 0.5 : arCount === 2 ? (1.0 / 1.4) : arCount === 1 ? (1.0 / 1.2) : 1.0;
  const mpPerMin = Math.round(60 / mpInterval);
  const regenRows = `
    <div class="stat-row"><span class="stat-name">HP Regen</span><span class="stat-value">${hpRegen?.amount && hpRegen?.interval ? `${hpRegen.amount} every ${hpRegen.interval}s` : '—'}</span></div>
    <div class="stat-row"><span class="stat-name">MP Regen (out of combat)</span><span class="stat-value">${mpPerMin} / min${arCount > 0 ? ` (Arcane Reservoir ×${arCount})` : ''}</span></div>
  `;

  // ── Skill / spell power bonuses ──
  const SB_LABELS = {
    all: 'All Skills', healing: 'Healing', buff: 'Buff', debuff: 'Debuff',
    fire: 'Fire Magic', ice: 'Ice Magic', lightning: 'Lightning Magic',
    water: 'Water Magic', earth: 'Earth Magic', holy: 'Holy Magic',
    dark: 'Dark Magic', arcane: 'Arcane Magic',
    shieldBlock: 'Shield Block %', trapDamage: 'Trap Damage', bowDamage: 'Bow Damage',
    critChance: 'Crit Chance', critChanceBonus: 'Crit Chance',
    dodgeChance: 'Dodge Chance', blockChance: 'Block Chance',
    'direct-damage': 'Direct Damage Spells',
    elementalSpellDamage: 'Elemental Spell Dmg',
  };
  const SB_EXCLUDE = new Set(['shieldBlock', 'trapDamage', 'bowDamage', 'critChance', 'critChanceBonus', 'dodgeChance', 'blockChance']);
  const sbEntries = Object.entries(m.skillBonuses ?? {}).filter(([k, v]) => v && !SB_EXCLUDE.has(k));
  const sbRows = sbEntries.length
    ? sbEntries.map(([key, val]) => {
        const label = SB_LABELS[key] ?? key;
        const valStr = (key === 'critChance' || key === 'critChanceBonus' || key === 'dodgeChance' || key === 'elementalSpellDamage')
          ? `${sign(val)}${Math.round(val * 100)}%`
          : `${sign(val)}${val}`;
        return `<div class="stat-row"><span class="stat-name">${label}</span><span class="stat-value">${valStr}</span></div>`;
      }).join('')
    : `<div class="stat-row" style="opacity:0.6;"><span class="stat-name">None</span><span class="stat-value"></span></div>`;

  // ── Misc ──
  const miscRows = `
    ${m.job ? `<div class="stat-row"><span class="stat-name">Job</span><span class="stat-value">${m.job}</span></div>` : ''}
    ${m.stance ? `<div class="stat-row"><span class="stat-name">Stance</span><span class="stat-value">${getStanceDef?.(m.stance)?.name ?? m.stance}</span></div>` : ''}
    <div class="stat-row"><span class="stat-name">Level</span><span class="stat-value">${m.level ?? 0}</span></div>
  `;

  body.innerHTML = `
    <div class="equip-stats-grid">
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Core Attributes</h3>
        ${attrRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Vitals</h3>
        ${vitalsRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Defence</h3>
        ${defenceRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Offence</h3>
        ${offenceRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Elemental Resistances</h3>
        ${elemRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Status Resistances</h3>
        ${statusRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Regeneration</h3>
        ${regenRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Skill &amp; Spell Power</h3>
        ${sbRows}
      </section>
      <section class="equip-stats-group">
        <h3 class="equip-stats-h">Profile</h3>
        ${miscRows}
      </section>
    </div>
  `;
}

function _memberHasLayTrap(m) {
  if (!m || m.isEmpty) return false;
  const skills = m.skills;
  if (!Array.isArray(skills)) return false;
  return skills.some(s => (typeof s === 'string' ? s : s?.name) === 'Lay Trap');
}

function _canUseSpikeTrap(m) {
  return (m?.trapConfig?.progression ?? 0) >= 3;
}
function _canUseElementalTrap(m) {
  return (m?.trapConfig?.progression ?? 0) >= 4;
}
function _canUseTriggerDelay(m) {
  return (m?.trapConfig?.progression ?? 0) >= 6;
}

// 10-node progression sequence. Each node bumps either damage, freeze, or unlocks a feature.
// D = +20% damage, F = +25% freeze duration.
const TRAP_PROGRESSION_NODES = [
  { kind: 'freeze' },         // 1
  { kind: 'damage' },         // 2
  { kind: 'unlock-spike'   }, // 3
  { kind: 'unlock-element' }, // 4
  { kind: 'damage' },         // 5
  { kind: 'trigger-delay' },  // 6
  { kind: 'damage' },         // 7
  { kind: 'freeze' },         // 8
  { kind: 'damage' },         // 9
  { kind: 'damage' },         // 10
];
const TRAP_DAMAGE_PER_NODE = 0.20;
const TRAP_FREEZE_PER_NODE = 0.25;

function _getTrapProgressionMults(progression) {
  const lvl = Math.max(0, Math.min(TRAP_PROGRESSION_NODES.length, progression | 0));
  let dmg = 0, frz = 0;
  for (let i = 0; i < lvl; i++) {
    if (TRAP_PROGRESSION_NODES[i].kind === 'damage') dmg++;
    else frz++;
  }
  return {
    damageMult: 1 + dmg * TRAP_DAMAGE_PER_NODE,
    freezeMult: 1 + frz * TRAP_FREEZE_PER_NODE,
    damageNodes: dmg,
    freezeNodes: frz,
  };
}

function _getTrapElementOptions() {
  const opts = [{ id: 'none', label: 'None', color: '#888888', symbol: '∅' }];
  for (const id of ELEMENT_IDS) {
    const e = ELEMENTS[id];
    opts.push({ id, label: e.name ?? id, color: e.color ?? '#888', symbol: e.symbol ?? '' });
  }
  return opts;
}

let _lastTrapConfigKey = null;
// Tracks the trap-mastery node that was *just* unlocked (via Trapper's Manual)
// so _renderTrapConfigTab can apply a temporary highlight to it.
//   { memberIndex, level } | null
let _recentTrapUnlock = null;
let _recentTrapUnlockTimer = null;
const _RECENT_TRAP_UNLOCK_MS = 3500;

function _flashTrapNodeUnlock(memberIndex, level) {
  _recentTrapUnlock = { memberIndex, level };
  if (_recentTrapUnlockTimer) clearTimeout(_recentTrapUnlockTimer);
  _recentTrapUnlockTimer = setTimeout(() => {
    _recentTrapUnlock = null;
    _recentTrapUnlockTimer = null;
    // If the modal is still open on this member with the trap-config tab,
    // re-render to drop the highlight.
    if (activeCharIndex === memberIndex && _activeEquipTab === 'trapconfig') {
      const m = party[memberIndex];
      if (m) _renderTrapConfigTab(m, memberIndex, true);
    }
  }, _RECENT_TRAP_UNLOCK_MS);
}

function _renderTrapConfigTab(m, memberIndex, force = false) {
  const container = document.getElementById('trapconfig-container');
  if (!container) return;

  if (!_memberHasLayTrap(m)) {
    const key = `noskill|${memberIndex}|${m?.name}`;
    if (!force && key === _lastTrapConfigKey) return;
    _lastTrapConfigKey = key;
    container.innerHTML = `<div style="padding:20px;color:#aaa;">${m.name} does not know the Lay Trap skill.</div>`;
    return;
  }

  if (!m.trapConfig) m.trapConfig = { element: 'none', type: 'trap1', progression: 0, delay: false };
  if (!m.trapConfig.type) m.trapConfig.type = 'trap1';
  if (m.trapConfig.progression == null) m.trapConfig.progression = 0;
  if (m.trapConfig.delay == null) m.trapConfig.delay = false;

  // Auto-revert locked selections if mastery dropped beneath their unlock
  if (m.trapConfig.type === 'spike' && !_canUseSpikeTrap(m)) m.trapConfig.type = 'trap1';
  if (m.trapConfig.element && m.trapConfig.element !== 'none' && !_canUseElementalTrap(m)) {
    m.trapConfig.element = 'none';
  }
  if (m.trapConfig.delay && !_canUseTriggerDelay(m)) m.trapConfig.delay = false;

  const current = m.trapConfig.element ?? 'none';
  const currentType = m.trapConfig.type;
  const progression = m.trapConfig.progression;

  const highlightLevel = (_recentTrapUnlock && _recentTrapUnlock.memberIndex === memberIndex)
    ? _recentTrapUnlock.level : 0;
  const key = `${memberIndex}|${current}|${currentType}|${m.trapConfig.delay}|${progression}|${window.currentLevel ?? 1}|hl${highlightLevel}`;
  if (!force && key === _lastTrapConfigKey) return;
  _lastTrapConfigKey = key;

  const dungeonLevel = window.currentLevel ?? 1;
  const typeDef = TRAPS_DATA[currentType] ?? TRAPS_DATA.trap1;
  const tierKeys = Object.keys(typeDef.damage ?? {}).map(Number).filter(Number.isFinite);
  const maxTier = tierKeys.length ? Math.max(...tierKeys) : 1;
  const eff = Math.min(maxTier, Math.max(1, dungeonLevel));
  const baseRange = typeDef.damage?.[eff] ?? { min: 0, max: 0 };
  const mults = _getTrapProgressionMults(progression);
  const range = {
    min: Math.max(1, Math.round(baseRange.min * mults.damageMult)),
    max: Math.max(1, Math.round(baseRange.max * mults.damageMult)),
  };
  const baseFreezeMs = typeDef.freezeMs ?? 0;
  const freezeSec = (baseFreezeMs * mults.freezeMult / 1000).toFixed(1);
  const baseFreezeSec = (baseFreezeMs / 1000).toFixed(1);

  const elementUnlocked = _canUseElementalTrap(m);
  const elementOptions = _getTrapElementOptions();
  const elementTiles = elementOptions.map(opt => {
    const active = opt.id === current;
    const locked = opt.id !== 'none' && !elementUnlocked;
    const border = active ? `3px solid ${opt.color}` : (locked ? '2px solid #2a2a2a' : '2px solid #333');
    const bg = active ? `${opt.color}22` : '#1a1a1a';
    const opacity = locked ? '0.4' : '1';
    const cursor = locked ? 'not-allowed' : 'pointer';
    const lockHtml = locked
      ? `<div style="position:absolute;top:4px;right:6px;font-size:11px;color:#aaa;">🔒</div>`
      : '';
    const title = locked ? 'Requires Trap Mastery L4 (Elemental Trapper)' : opt.label;
    return `
      <button class="trapconfig-tile" data-element="${opt.id}" ${locked ? 'data-locked="1"' : ''} title="${title}" style="
        position:relative;
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        width:90px;height:90px;border:${border};background:${bg};
        border-radius:6px;cursor:${cursor};color:#fff;font-family:inherit;opacity:${opacity};">
        ${lockHtml}
        <div style="width:36px;height:36px;border-radius:50%;background:${opt.color};margin-bottom:6px;
          display:flex;align-items:center;justify-content:center;
          font-size:20px;color:#fff;text-shadow:0 0 4px rgba(0,0,0,0.6);
          box-shadow:0 0 8px ${opt.color};">${opt.symbol ?? ''}</div>
        <div style="font-size:12px;">${opt.label}</div>
      </button>`;
  }).join('');

  const delayUnlocked = _canUseTriggerDelay(m);
  const currentDelay = m.trapConfig.delay ?? false;

  const TYPE_REQUIRES = { spike: m => _canUseSpikeTrap(m) };
  const TYPE_LOCK_REASON = { spike: 'Requires Trap Mastery L3 (Spike Trap)' };
  const trapTypes = Object.entries(TRAPS_DATA);
  const typeTiles = trapTypes.map(([id, def]) => {
    const requires = TYPE_REQUIRES[id];
    const locked = requires ? !requires(m) : false;
    const active = id === currentType;
    const border = active ? `3px solid #c07030` : (locked ? '2px solid #2a2a2a' : '2px solid #333');
    const bg = active ? `#c0703022` : '#1a1a1a';
    const opacity = locked ? '0.4' : '1';
    const cursor = locked ? 'not-allowed' : 'pointer';
    const d1 = def.damage?.[1];
    const dmgPreview = d1 ? `${d1.min}–${d1.max}` : '—';
    const iconHtml = def.icon
      ? `<img src="${asset(def.icon)}" alt="" style="width:96px;height:96px;object-fit:contain;margin-bottom:6px;pointer-events:none;">`
      : `<div style="width:96px;height:96px;margin-bottom:6px;"></div>`;
    const lockHtml = locked
      ? `<div style="position:absolute;top:6px;right:8px;font-size:13px;color:#ddd;">🔒</div>`
      : '';
    const title = locked ? TYPE_LOCK_REASON[id] : (def.label ?? id);

    const toggleActive = currentDelay && delayUnlocked && !locked;
    const delayOpacity = delayUnlocked ? (locked ? '0.4' : '1') : '0.3';
    const delayCursor = (delayUnlocked && !locked) ? 'pointer' : 'not-allowed';
    const toggleBorder = toggleActive ? '1px solid #50c080' : '1px solid #444';
    const toggleBg = toggleActive ? '#50c08022' : 'transparent';
    const toggleColor = toggleActive ? '#50c080' : '#888';
    const toggleIcon = currentDelay ? '⏱ 2s' : '⚡ Inst';
    const toggleTitle = delayUnlocked ? 'Toggle 2s arming delay' : 'Requires Trap Mastery L6 (Trigger Delay)';

    const delayToggleHtml = `
      <button class="trapconfig-delay-toggle" data-locked="${(!delayUnlocked || locked) ? '1' : ''}" title="${toggleTitle}" style="
        width: 100%; height: 28px; border-radius: 4px; border: ${toggleBorder}; background: ${toggleBg};
        color: ${toggleColor}; font-size: 11px; font-weight: bold; cursor: ${delayCursor}; opacity: ${delayOpacity};
        display: flex; align-items: center; justify-content: center; margin-top: 6px; font-family: inherit; transition: all 0.2s;">
        Delay: ${toggleIcon}
      </button>
    `;

    return `
      <div style="display:flex; flex-direction:column; width:170px;">
        <button class="trapconfig-type-tile" data-type="${id}" ${locked ? 'data-locked="1"' : ''} title="${title}" style="
          position:relative;
          display:flex;flex-direction:column;align-items:center;justify-content:flex-start;
          width:100%;height:166px;border:${border};background:${bg};
          border-radius:6px;cursor:${cursor};color:#fff;font-family:inherit;padding:10px;opacity:${opacity};">
          ${lockHtml}
          ${iconHtml}
          <div style="font-size:13px;font-weight:bold;margin-bottom:4px;">${def.label ?? id}</div>
          <div style="font-size:11px;color:#aaa;">L1 dmg ${dmgPreview}</div>
          <div style="font-size:11px;color:#aaa;">freeze ${((def.freezeMs ?? 0) / 1000).toFixed(1)}s</div>
        </button>
        ${delayToggleHtml}
      </div>`;
  }).join('');

  const elementLabel = elementOptions.find(o => o.id === current)?.label ?? 'None';
  const damageTypeStr = current === 'none' ? 'physical' : current;

  const PROG_STYLES = {
    'unlock-spike':   { accent: '#c07030', symbol: '🪤', label: 'Spike',  tip: 'Unlocks Spike Trap' },
    'unlock-element': { accent: '#aa66cc', symbol: '✦',  label: 'Elem',   tip: 'Unlocks Elemental Trapper' },
    'trigger-delay':  { accent: '#50c080', symbol: '⏱',  label: 'delay',  tip: 'Unlocks Trigger Delay' },
    'damage':         { accent: '#d05030', symbol: '⚔',  label: 'dmg',    tip: '+20% trap damage' },
    'freeze':         { accent: '#4090d0', symbol: '❄',  label: 'frz',    tip: '+25% freeze duration' },
  };
  const progressionTiles = TRAP_PROGRESSION_NODES.map((node, idx) => {
    const level = idx + 1;
    const acquired = progression >= level;
    const st = PROG_STYLES[node.kind] ?? PROG_STYLES.damage;
    const justUnlocked = highlightLevel === level;
    const border = acquired ? `2px solid ${st.accent}` : '2px dashed #555';
    const bg = acquired ? `${st.accent}33` : '#15151a';
    const opacity = acquired ? '1' : '0.55';
    const cls = justUnlocked
      ? 'trapconfig-prog-node trapconfig-prog-node--just-unlocked'
      : 'trapconfig-prog-node';
    return `
      <div class="${cls}" data-level="${level}" title="${st.tip}" style="
        position:relative;
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        width:60px;height:72px;border:${border};background:${bg};
        border-radius:6px;color:#fff;font-family:inherit;opacity:${opacity};">
        <div style="font-size:11px;color:#aaa;">${level}</div>
        <div style="font-size:22px;color:${st.accent};">${st.symbol}</div>
        <div style="font-size:10px;color:#888;">${st.label}</div>
      </div>`;
  }).join('');

  container.innerHTML = `
    <div style="padding:20px;color:#ddd;max-width:760px;margin:0 auto;">
      <div style="color:#aaa;margin-bottom:8px;">Trap type:</div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:24px;align-items:flex-start;">
        ${typeTiles}
      </div>

      <div style="color:#aaa;margin-bottom:8px;">Element (replaces damage type):</div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:24px;">
        ${elementTiles}
      </div>

      <div style="color:#aaa;margin-bottom:8px;">
        Trap mastery (level ${progression}/${TRAP_PROGRESSION_NODES.length}) —
        <span style="color:#d05030;">+${Math.round(mults.damageMult * 100 - 100)}% damage</span>,
        <span style="color:#4090d0;">+${Math.round(mults.freezeMult * 100 - 100)}% freeze</span>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:24px;">
        ${progressionTiles}
      </div>

      <div style="border-top:1px solid #333;padding-top:14px;color:#bbb;">
        <div>Next trap laid by <span style="color:#fff;">${m.name}</span>:</div>
        <div style="margin-top:6px;">
          Type: <span style="color:#fff;">${typeDef.label ?? currentType}</span>
        </div>
        <div>
          Damage: <span style="color:#fff;">${range.min}–${range.max}</span>
          (dungeon-level ${dungeonLevel} base ${baseRange.min}–${baseRange.max}, ×${mults.damageMult.toFixed(2)})
        </div>
        <div>Freeze: <span style="color:#fff;">${freezeSec}s</span> (base ${baseFreezeSec}s, ×${mults.freezeMult.toFixed(2)})</div>
        <div>Damage type: <span style="color:#fff;text-transform:capitalize;">${damageTypeStr}</span></div>
        <div style="color:#888;font-size:12px;margin-top:10px;">
          Element ${elementLabel === 'None' ? 'is off' : `(${elementLabel})`} — monster elemental resistances will apply.
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('.trapconfig-tile').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.locked) return;
      m.trapConfig.element = btn.dataset.element;
      _renderTrapConfigTab(m, memberIndex, true);
    });
  });
  container.querySelectorAll('.trapconfig-type-tile').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.locked) return;
      m.trapConfig.type = btn.dataset.type;
      _renderTrapConfigTab(m, memberIndex, true);
    });
  });
  container.querySelectorAll('.trapconfig-delay-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.locked) return;
      m.trapConfig.delay = !m.trapConfig.delay;
      _renderTrapConfigTab(m, memberIndex, true);
    });
  });
}

function _renderSkillTreeTab(m, memberIndex, force = false) {
  const pending = (m.pendingNodePicks ?? 0) > 0;

  // Build a key that captures everything that affects what's rendered.
  // If nothing has changed, skip the rebuild — otherwise we'd destroy the
  // skill-tree DOM every game tick and clicks would never complete.
  const acquiredCount = (m.acquiredNodes ?? []).length;
  const key = `${memberIndex}|${m.skillTreeId}|${acquiredCount}|${m.pendingNodePicks ?? 0}|${m.pendingNodeChoice ?? ''}`;
  const treeContainer = document.getElementById('cd-skill-tree-container');
  const treeAlreadyRendered = treeContainer && treeContainer.querySelector('.tree-viewport');
  const skipTreeRebuild = !force && key === _lastRenderedTreeKey && treeAlreadyRendered;

  // Only reset the detail panel when switching members (or first open).
  // Don't wipe it on tree rebuilds caused by node selection — the user
  // explicitly clicked a node to see its details.
  const memberChanged = !_lastRenderedTreeKey || _lastRenderedTreeKey.split('|')[0] !== String(memberIndex);
  if (memberChanged) {
    // Hide the detail box, show the placeholder until a node is clicked
    const sidebar = document.getElementById('equip-st-sidebar');
    const placeholder = document.getElementById('equip-st-placeholder');
    if (sidebar) sidebar.classList.add('equip-st-sidebar--hidden');
    if (placeholder) placeholder.style.display = '';
    m.detailFocusNodeId = null;
  }

  const pendingRow = document.getElementById('equip-st-pending-row');
  const pendingLabel = document.getElementById('cd-stat-points-remaining');
  if (pendingRow) pendingRow.style.display = pending ? 'flex' : 'none';
  if (pendingLabel) {
    const picks = m.pendingNodePicks ?? 0;
    pendingLabel.textContent = picks === 1 ? '1 node pick available' : `${picks} node picks available`;
  }

  if (!skipTreeRebuild && treeContainer) {
    _lastRenderedTreeKey = key;
    // Defer to next frame so the panel has its final layout dimensions
    // (otherwise the auto-fit zoom/pan calculations use 0×0).
    requestAnimationFrame(() => {
      renderSkillTree(m, treeContainer, (node) => {
        _showNodeDetail(node, m);
        const confirmBtn = document.getElementById('char-dev-confirm');
        if (confirmBtn) {
          confirmBtn.disabled = !m.pendingNodeChoice;
          confirmBtn.title = m.pendingNodeChoice ? '' : 'Select a node first';
        }
      });
    });
  }

  const footer = document.getElementById('char-dev-footer');
  const confirmBtn = document.getElementById('char-dev-confirm');
  if (footer) footer.style.display = pending ? 'flex' : 'none';
  if (confirmBtn && pending) {
    confirmBtn.disabled = !m.pendingNodeChoice;
    confirmBtn.title = m.pendingNodeChoice ? '' : 'Select a node first';
  }
}

function _renderStancesTab(m, memberIndex, force = false) {
  const container = document.getElementById('cd-stances-container');
  if (!container) return;

  const ids = getAvailableStances(m);
  // Skip rebuild if nothing has changed (refreshEquipmentModal fires every frame)
  const key = `${memberIndex}|${(ids ?? []).join(',')}|${m.stance ?? ''}`;
  const alreadyRendered = container.firstElementChild;
  if (!force && key === _lastRenderedStancesKey && alreadyRendered) return;
  _lastRenderedStancesKey = key;
  container.innerHTML = '';

  if (!ids || ids.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'cd-stances-empty';
    empty.innerHTML = `
      <div class="cd-stances-empty-title">No Stances Unlocked</div>
      <div class="cd-stances-empty-desc">Stance Tomes teach this character new combat stances. Once learned, switch between them with a right-click on their portrait during combat.</div>
    `;
    container.appendChild(empty);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'cd-stances-grid';
  ids.forEach(id => {
    const def = getStanceDef(id, m);
    if (!def) return;
    const isActive = m.stance === id;
    const card = document.createElement('div');
    card.className = 'cd-stance-card' + (isActive ? ' cd-stance-card--active' : '');

    const splash = def.splashImage || def.portrait || def.icon;
    const art = document.createElement('div');
    art.className = 'cd-stance-art';
    if (splash) {
      const img = document.createElement('img');
      img.crossOrigin = 'anonymous';
      img.src = asset(splash);
      img.alt = def.name;
      art.appendChild(img);
    }
    if (isActive) {
      const badge = document.createElement('div');
      badge.className = 'cd-stance-active-badge';
      badge.textContent = 'Active';
      art.appendChild(badge);
    }
    card.appendChild(art);

    const body = document.createElement('div');
    body.className = 'cd-stance-body';
    const title = document.createElement('div');
    title.className = 'cd-stance-name';
    title.textContent = def.name;
    body.appendChild(title);

    const desc = document.createElement('div');
    desc.className = 'cd-stance-desc';
    desc.textContent = def.description || '';
    body.appendChild(desc);

    const actions = document.createElement('div');
    actions.className = 'cd-stance-actions';
    const btn = document.createElement('button');
    btn.className = 'cd-stance-btn';
    btn.textContent = isActive ? 'Drop Stance' : 'Activate';
    btn.addEventListener('click', () => {
      setStance(memberIndex, isActive ? null : id);
      _renderStancesTab(m, memberIndex);
    });
    actions.appendChild(btn);
    body.appendChild(actions);

    card.appendChild(body);
    grid.appendChild(card);
  });
  container.appendChild(grid);
}

function _setDetailIcon(iconPath, textFallback = '') {
  const el = document.getElementById('cd-detail-icon');
  if (!el) return;
  el.innerHTML = '';
  if (iconPath) {
    const img = document.createElement('img');
    img.src = asset(iconPath);
    img.alt = '';
    el.appendChild(img);
    el.classList.add('has-icon');
  } else if (textFallback) {
    el.textContent = textFallback;
    el.classList.add('has-icon');
  } else {
    el.classList.remove('has-icon');
  }
  // Show/hide the separator based on whether there will be body text
  // (caller updates desc/potency after this, so just ensure sep is visible when icon shown)
  const sep = document.getElementById('cd-detail-sep');
  if (sep) sep.classList.toggle('hidden', !iconPath && !textFallback);
}

function _showSkillDetail(skill, m, cardEl = null) {
  document.getElementById('cd-detail-name').textContent = skill.name;
  const def = getItemDef(skill.name) || SKILLS_DATA[skill.name];
  document.getElementById('cd-detail-action').textContent = (def?.isPassive ? 'Passive' : 'Action') + ' Skill';
  document.getElementById('cd-detail-desc').textContent = def?.description || '';

  const pot = _formatSkillPotency(skill.name, m);
  document.getElementById('cd-detail-potency').innerHTML = pot ? (Array.isArray(pot) ? pot.join('<br>') : pot) : '';

  _setDetailIcon(def?.icon ?? null);

  document.querySelectorAll('#cd-char-skills .skill-card, #cd-available-skills .skill-card').forEach(c => c.classList.remove('skill-card--detail-selected'));
  if (cardEl) cardEl.classList.add('skill-card--detail-selected');
}

function _showNodeDetail(node, m) {
  // Reveal the floating detail box, hide the placeholder text
  const sidebar = document.getElementById('equip-st-sidebar');
  const placeholder = document.getElementById('equip-st-placeholder');
  if (sidebar) sidebar.classList.remove('equip-st-sidebar--hidden');
  if (placeholder) placeholder.style.display = 'none';

  document.getElementById('cd-detail-name').textContent = node.label;
  if (node.type === 'start') {
    document.getElementById('cd-detail-action').textContent = 'Starting Node';
    document.getElementById('cd-detail-desc').textContent = 'Your journey begins here.';
    document.getElementById('cd-detail-potency').textContent = '';
    _setDetailIcon(null, '★');
  } else if (node.type === 'stat') {
    document.getElementById('cd-detail-action').textContent = 'Stat Bonus';
    const desc = Object.entries(node.benefit)
      .map(([stat, val]) => `+${val} ${stat.charAt(0).toUpperCase() + stat.slice(1)}`)
      .join(', ');
    document.getElementById('cd-detail-desc').textContent = desc;
    document.getElementById('cd-detail-potency').textContent = '';
    // Icon: use explicit node.icon, or derive from benefit stats
    const statKeys = Object.keys(node.benefit);
    const derivedIcon = node.icon
      ?? (statKeys.length > 1
        ? '/skills/mixed-stat-increase.webp'
        : `/skills/${statKeys[0]}-increase.webp`);
    _setDetailIcon(derivedIcon);
  } else if (node.type === 'skill') {
    const skillName = node.benefit.skill;
    const def = SKILLS_DATA[skillName];
    document.getElementById('cd-detail-action').textContent = (def?.isPassive ? 'Passive' : 'Action') + ' Skill';
    document.getElementById('cd-detail-desc').textContent = def?.description || '';
    const pot = _formatSkillPotency(skillName, m);
    document.getElementById('cd-detail-potency').innerHTML = pot ? (Array.isArray(pot) ? pot.join('<br>') : pot) : '';
    _setDetailIcon(node.icon ?? def?.icon ?? null);
  }
}

// ─────────────────────────────────────────────
//  SPELLBOOK MODAL
// ─────────────────────────────────────────────

const _SB_SPELL_SLOTS = ['leftHand', 'rightHand', 'skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6'];

const _SB_SLOT_LABELS = {
  leftHand: 'Left Hand', rightHand: 'Right Hand',
  skill: 'Slot I', skill2: 'Slot II', skill3: 'Slot III',
  skill4: 'Slot IV', skill5: 'Slot V', skill6: 'Slot VI',
};

const _SB_TYPE_LABELS = {
  'direct-damage': 'Direct Damage', 'healing': 'Healing',
  'buff': 'Buff', 'debuff': 'Debuff',
};

const _SB_TARGET_LABELS = {
  monster: 'Single Enemy', 'monsters-aoe': 'All Nearby', 'monsters-line': 'Line',
  'party-member': 'Party Member', party: 'Entire Party',
};

let _sbCharIndex = null;
let _sbSelectedSpell = null;

function _openSpellSelectionModal(charIndex) {
  _sbCharIndex = charIndex;
  _sbSelectedSpell = null;
  playItemSound('scroll');

  const overlay = document.getElementById('spell-selection-overlay');
  overlay.classList.remove('spell-sel-hidden');

  const m = party[charIndex];
  _sbBuildRibbon(m);
  _sbRefreshSlots(m);
  document.getElementById('sb-slots-hint').textContent = 'Select a spell on the left, then click a slot to assign it.';
  document.getElementById('sb-slots-hint').classList.remove('sb-slots-hint--active');
  _sbSetSlotsSelectable(false);

  // Auto-select the first spell tab
  const firstTab = document.querySelector('#sb-ribbon .sb-ribbon-icon');
  if (firstTab) firstTab.click();
}

function _sbBuildRibbon(m) {
  const ribbon = document.getElementById('sb-ribbon');
  ribbon.innerHTML = '';
  const learnedSpells = m.spells || [];

  if (learnedSpells.length === 0) {
    ribbon.innerHTML = '<div class="sb-ribbon-empty">No spells learned — study spell scrolls.</div>';
    return;
  }

  // Group spells by type, preserving a defined order
  const TYPE_ORDER = ['direct-damage', 'debuff', 'healing', 'buff'];
  const groups = {};
  learnedSpells.forEach(spell => {
    const spellDef = SPELLS.find(s => s.name === spell.name);
    if (!spellDef) return;
    const t = spellDef.type || 'other';
    if (!groups[t]) groups[t] = [];
    groups[t].push(spellDef);
  });

  const orderedTypes = [
    ...TYPE_ORDER.filter(t => groups[t]),
    ...Object.keys(groups).filter(t => !TYPE_ORDER.includes(t)),
  ];

  orderedTypes.forEach(type => {
    const spells = groups[type];
    const typeInfo = SPELL_TYPE_ICONS[type];

    const group = document.createElement('div');
    group.className = 'sb-tab-group';

    // Category marker tab
    const catTab = document.createElement('div');
    catTab.className = 'sb-tab-group-marker';
    catTab.title = _SB_TYPE_LABELS[type] || type;
    catTab.style.color = typeInfo?.color || '#8a6040';
    catTab.textContent = typeInfo?.symbol || '?';
    group.appendChild(catTab);

    spells.forEach(spellDef => {
      const icon = document.createElement('div');
      icon.className = 'sb-ribbon-icon';
      icon.dataset.spellName = spellDef.name;
      icon.innerHTML = `<img src="${asset(spellDef.icon)}" alt="${spellDef.name}" />`;
      icon.title = spellDef.name;

      const isEquipped = _SB_SPELL_SLOTS.some(k => m.equipment?.[k]?.name === spellDef.name);
      if (isEquipped) icon.classList.add('sb-ribbon-icon--equipped');

      icon.addEventListener('click', () => {
        ribbon.querySelectorAll('.sb-ribbon-icon').forEach(el => el.classList.remove('sb-ribbon-icon--selected'));
        icon.classList.add('sb-ribbon-icon--selected');
        _sbSelectedSpell = spellDef;
        _sbRenderDetail(spellDef, m);
        _sbSetSlotsSelectable(true);
        const hint = document.getElementById('sb-slots-hint');
        hint.textContent = `Click a slot on the right to assign ${spellDef.name}.`;
        hint.classList.add('sb-slots-hint--active');
        playItemSound('scroll');
      });

      group.appendChild(icon);
    });

    ribbon.appendChild(group);
  });
}

function _sbRenderDetail(spellDef, m) {
  const detail = document.getElementById('sb-detail');
  const typeLabel = _SB_TYPE_LABELS[spellDef.type] || spellDef.type;
  const typeIcon = SPELL_TYPE_ICONS[spellDef.type];

  // Set spell type on the whole left page to tint it
  const leftPage = detail.closest('.spellbook-left-page');
  if (leftPage) leftPage.setAttribute('data-spell-type', spellDef.type);

  let statsHtml = `
    <div class="sb-stat">
      <span class="sb-stat-label">MP Cost</span>
      <span class="sb-stat-val sb-stat-val--mp">${spellDef.mpCost}</span>
    </div>
    <div class="sb-stat">
      <span class="sb-stat-label">Target</span>
      <span class="sb-stat-val">${_SB_TARGET_LABELS[spellDef.target] || spellDef.target}</span>
    </div>
    <div class="sb-stat">
      <span class="sb-stat-label">Delay</span>
      <span class="sb-stat-val">${spellDef.delay}s</span>
    </div>`;

  if (spellDef.element) {
    const elemDef = ELEMENTS[spellDef.element];
    const color = elemDef?.color ?? '#c8b080';
    const symbol = elemDef?.symbol ?? '';
    const name = elemDef?.name ?? spellDef.element;
    statsHtml += `<div class="sb-stat"><span class="sb-stat-label">Element</span><span class="sb-stat-val sb-stat-val--element" style="color:${color}">${symbol} ${name}</span></div>`;
  }

  if (spellDef.magnitudeFormula && spellDef.magnitudeScale) {
    const statName = spellDef.magnitudeFormula.charAt(0).toUpperCase() + spellDef.magnitudeFormula.slice(1);
    const currentStat = m.effectiveStats?.[spellDef.magnitudeFormula] ?? m.stats?.[spellDef.magnitudeFormula] ?? 0;
    const approx = Math.round(currentStat * spellDef.magnitudeScale);
    statsHtml += `<div class="sb-stat">
      <span class="sb-stat-label">Power Formula</span>
      <span class="sb-stat-val">${statName} × ${spellDef.magnitudeScale} ≈ ${approx}</span>
    </div>`;
  }

  detail.innerHTML = `
    <div class="sb-detail-content">
      ${typeIcon ? `<div class="sb-detail-watermark" style="color:${typeIcon.color}">${typeIcon.symbol}</div>` : ''}
      <div class="sb-detail-header">
        <img class="sb-detail-icon" src="${asset(spellDef.icon)}" alt="${spellDef.name}" />
        <div class="sb-detail-name-area">
          <div class="sb-detail-name">${spellDef.name}</div>
          <span class="sb-detail-type sb-detail-type--${spellDef.type}">${typeIcon ? `<span class="sb-type-icon" style="color:${typeIcon.color}">${typeIcon.symbol}</span> ` : ''}${typeLabel}</span>
          <div class="sb-detail-desc">${spellDef.description}</div>
        </div>
      </div>
      <div class="sb-detail-stats">${statsHtml}</div>
    </div>`;
}

function _sbRefreshSlots(m) {
  _SB_SPELL_SLOTS.forEach(slotKey => {
    const slotEl = document.getElementById(`sb-slot-${slotKey}`);
    if (!slotEl) return;
    const item = m.equipment?.[slotKey] ?? null;

    // Icon
    const iconWrap = slotEl.querySelector('.sb-slot-icon-wrap');
    if (iconWrap) {
      let iconSrc = null;
      if (item) {
        const spellDef = SPELLS.find(s => s.name === item.name);
        const itemDef = spellDef || (item.name ? getItemDef(item.name) : null);
        iconSrc = itemDef?.icon ?? null;
      }
      iconWrap.innerHTML = iconSrc
        ? `<img src="${asset(iconSrc)}" alt="${item.name}" />`
        : '';
    }

    // Item name label
    const nameLabel = slotEl.querySelector('.sb-slot-item-name');
    if (nameLabel) nameLabel.textContent = item?.name ?? '—';

    slotEl.classList.toggle('sb-slot--has-spell', item?.slot === 'spell');
    slotEl.classList.toggle('sb-slot--has-item', !!item && item.slot !== 'spell');
  });
}

function _sbRefreshRibbonDots(m, ribbon) {
  ribbon.querySelectorAll('.sb-ribbon-icon[data-spell-name]').forEach(iconEl => {
    const isEquipped = _SB_SPELL_SLOTS.some(k => m.equipment?.[k]?.name === iconEl.dataset.spellName);
    iconEl.classList.toggle('sb-ribbon-icon--equipped', isEquipped);
  });
}

function _sbSetSlotsSelectable(on) {
  _SB_SPELL_SLOTS.forEach(slotKey => {
    const el = document.getElementById(`sb-slot-${slotKey}`);
    if (el) el.classList.toggle('sb-slot--selectable', on);
  });
}

// Slot click delegation (single listener on the overlay)
document.getElementById('spell-selection-overlay').addEventListener('click', (e) => {
  // Close on backdrop click
  if (e.target.id === 'spell-selection-overlay') {
    e.target.classList.add('spell-sel-hidden');
    return;
  }

  // Slot assignment
  const slotEl = e.target.closest('[data-equip-slot]');
  if (slotEl && _sbSelectedSpell && _sbCharIndex !== null) {
    const m = party[_sbCharIndex];
    const slotKey = slotEl.dataset.equipSlot;
    m.equipment[slotKey] = { name: _sbSelectedSpell.name, slot: 'spell' };
    updateEffectiveStats(m);
    _sbRefreshSlots(m);
    _sbRefreshRibbonDots(m, document.getElementById('sb-ribbon'));
    playItemSound('spell-assigned');
    refreshPartyCards();
    const hint = document.getElementById('sb-slots-hint');
    hint.textContent = `${_sbSelectedSpell.name} assigned to ${_SB_SLOT_LABELS[slotKey]}.`;
    return;
  }

  // Page turning navigation
  if (!e.target.closest('.sb-close-btn')) {
    const leftPageClick = e.target.closest('.spellbook-left-page');
    const rightPageClick = e.target.closest('.spellbook-right-page');
    
    if (leftPageClick || rightPageClick) {
      const tabs = Array.from(document.querySelectorAll('#sb-ribbon .sb-ribbon-icon'));
      if (tabs.length === 0) return;

      const currentIndex = tabs.findIndex(tab => tab.classList.contains('sb-ribbon-icon--selected'));
      let targetIndex = currentIndex;

      if (leftPageClick && currentIndex > 0) {
        targetIndex = currentIndex - 1;
      } else if (rightPageClick && currentIndex >= 0 && currentIndex < tabs.length - 1) {
        targetIndex = currentIndex + 1;
      }

      if (targetIndex !== currentIndex && targetIndex >= 0) {
        tabs[targetIndex].click();
      }
    }
  }
});

document.getElementById('spell-sel-close').addEventListener('click', () => {
  playItemSound('scroll');
  document.getElementById('spell-selection-overlay').classList.add('spell-sel-hidden');
  if (_sbCharIndex !== null) renderModal(_sbCharIndex);
  refreshPartyCards();
});

// ─────────────────────────────────────────────────────────────────────────────
//  PARTY-MEMBER CLICK-TO-TARGET MODE
//  When a spell with target:'party-member' is activated the game enters a
//  rich, unmistakable targeting mode:
//    • Viewport subtly dims to spotlight the party cards
//    • Floating prompt banner shows the armed spell, [1-4] hotkeys, self-cast
//      double-click hint, and right-click/Esc cancel
//    • Spell-themed sparkle cursor + floating cursor badge
//    • Glowing curved SVG tether from caster's slot to cursor (snaps to portrait)
//    • Whole-card hover lift, projected HP/SP heal-preview bar, contextual
//      priority glow (injured / fatigued / poisoned)
//    • Keys 1–4 pick a living party member; double-clicking the active slot
//      self-casts; any other click/key/right-click cancels with audio feedback
// ─────────────────────────────────────────────────────────────────────────────

let _partyTargetPending  = null;   // { caster, casterIndex, hand, spellDef, theme, activeSlotEl }
let _ptmMousedownRef     = null;   // saved listener refs for clean removal
let _ptmKeydownRef       = null;
let _ptmContextmenuRef   = null;
let _ptmMousemoveRef     = null;
let _ptmHoveredIdx       = null;   // currently hovered living party member index
let _ptmLastPointer      = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

// Lightweight passive pointer tracker so tether & cursor badge appear right at
// the cursor on the very first frame of targeting mode.
if (typeof document !== 'undefined') {
  document.addEventListener('pointermove', (e) => {
    _ptmLastPointer.x = e.clientX;
    _ptmLastPointer.y = e.clientY;
  }, { passive: true });
}

/** Resolve the DOM element for a party member's hand or skill slot. */
function _ptmGetSlotEl(memberIndex, hand) {
  if (hand === 'left') return document.getElementById(`slot-lh-${memberIndex}`);
  if (hand === 'right') return document.getElementById(`slot-rh-${memberIndex}`);
  if (typeof hand === 'string' && hand.startsWith('skill')) {
    const suffix = hand === 'skill' ? '' : hand.replace('skill', '');
    return document.getElementById(`slot-sk${suffix}-${memberIndex}`);
  }
  return null;
}

/** Pick visual theme colors and preview behaviour for a party-member spell. */
function _getSpellTargetTheme(spellDef) {
  const at = spellDef?.attackType;
  if (at === ACTIONS.HEAL) {
    return {
      color: '#5ef59b',
      glow: '#22c55e',
      soft: 'rgba(78, 240, 138, 0.28)',
      core: '#d8ffe8',
      barType: 'hp',
    };
  }
  if (at === ACTIONS.REGENERATE) {
    return {
      color: '#86f7b4',
      glow: '#10b981',
      soft: 'rgba(134, 247, 180, 0.28)',
      core: '#e2ffef',
      barType: 'regen',
    };
  }
  if (at === ACTIONS.CURE_POISON) {
    return {
      color: '#42f5d1',
      glow: '#14b8a6',
      soft: 'rgba(66, 245, 209, 0.30)',
      core: '#dcfff8',
      barType: 'poison',
    };
  }
  if (at === ACTIONS.REJUVENATE) {
    return {
      color: '#ffd85c',
      glow: '#f59e0b',
      soft: 'rgba(255, 216, 92, 0.30)',
      core: '#fff5cf',
      barType: 'sp',
    };
  }
  return {
    color: '#d49bff',
    glow: '#a855f7',
    soft: 'rgba(200, 150, 255, 0.28)',
    core: '#f2e4ff',
    barType: 'generic',
  };
}

/** Check if a party member currently has an active poison debuff. */
function _ptmHasActivePoison(member) {
  return !!member?.activeDebuffs?.some(
    d => d.effectId === 'poison' && performance.now() < d.expiresAt
  );
}

/** Compute projected heal/SP/effect summary for hovering a target member. */
function _ptmGetTargetPreview(caster, spellDef, target) {
  const at = spellDef?.attackType;
  const isSelf = caster && target && caster.id === target.id;
  const who = isSelf ? 'Self' : (target?.name ?? 'Ally');

  if (at === ACTIONS.HEAL) {
    const raw = Math.floor(resolveSpellMagnitude('Heal', spellDef, caster));
    const missing = Math.max(0, (target.hpMax ?? 0) - (target.hp ?? 0));
    const gain = Math.min(raw, missing);
    return {
      barType: 'hp',
      gain,
      raw,
      tag: gain > 0 ? `Cast on ${who} (+${gain} HP)` : `Cast on ${who} (Full HP)`,
      badge: gain > 0 ? `${who} · +${gain} HP` : `${who} · Full HP`,
    };
  }
  if (at === ACTIONS.REJUVENATE) {
    const raw = Math.floor(resolveSpellMagnitude('Rejuvenate', spellDef, caster));
    const spMax = target.spMax ?? 100;
    const missing = Math.max(0, spMax - (target.sp ?? 0));
    const gain = Math.min(raw, missing);
    return {
      barType: 'sp',
      gain,
      raw,
      tag: gain > 0 ? `Cast on ${who} (+${gain} SP)` : `Cast on ${who} (Full SP)`,
      badge: gain > 0 ? `${who} · +${gain} SP` : `${who} · Full SP`,
    };
  }
  if (at === ACTIONS.CURE_POISON) {
    const poisoned = _ptmHasActivePoison(target);
    return {
      barType: 'poison',
      gain: 0,
      raw: 0,
      tag: poisoned ? `Purge Poison · ${who}` : `Cast on ${who} (Not poisoned)`,
      badge: poisoned ? `${who} · Purge Poison` : `${who}`,
    };
  }
  if (at === ACTIONS.REGENERATE) {
    const tick = Math.max(1, Math.round(resolveSpellMagnitude('Regeneration', spellDef, caster)));
    return {
      barType: 'regen',
      gain: 0,
      raw: tick,
      tag: `Cast on ${who} (+${tick} HP/2s)`,
      badge: `${who} · +${tick}/2s`,
    };
  }
  return {
    barType: 'generic',
    gain: 0,
    raw: 0,
    tag: `Cast on ${who}`,
    badge: who,
  };
}

/**
 * Build a spell-themed magical-sparkle cursor for party-member targeting.
 * Returns a CSS cursor data-URL string tinted to the spell's theme.
 */
function _buildSpellCursor(theme) {
  const SIZE = 40;
  const CX = 20, CY = 20;
  const c = document.createElement('canvas');
  c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext('2d');
  const glowColor = theme?.glow ?? '#c080ff';
  const coreColor = theme?.core ?? '#e8d0ff';
  const mainColor = theme?.color ?? '#ffffff';

  function star(x, y, r, a, color = '#ffffff', glow = glowColor, blur = 8) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.shadowColor = glow;
    ctx.shadowBlur  = blur;
    ctx.fillStyle   = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4 - Math.PI / 4;
      const len   = i % 2 === 0 ? r : r * 0.20;
      i === 0
        ? ctx.moveTo(Math.cos(angle) * len, Math.sin(angle) * len)
        : ctx.lineTo(Math.cos(angle) * len, Math.sin(angle) * len);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Outer themed halo
  ctx.save();
  const grad = ctx.createRadialGradient(CX, CY, 2, CX, CY, 17);
  grad.addColorStop(0,   theme?.soft ?? 'rgba(200,150,255,0.28)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1,   'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(CX, CY, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Central big star
  star(CX, CY, 13, 1.00, '#ffffff', glowColor, 10);
  star(CX, CY,  8, 0.95, coreColor, mainColor,  6);

  // Four corner sparkles
  star( 5,  5, 4.5, 0.88, '#ffffff', glowColor, 7);
  star(35,  5, 3.5, 0.78, coreColor, glowColor, 6);
  star( 5, 35, 3.5, 0.75, coreColor, glowColor, 6);
  star(35, 35, 4.0, 0.82, '#ffffff', glowColor, 7);

  return `url('${c.toDataURL()}') 20 20, crosshair`;
}

/** Create or update the SVG tether, backdrop, banner, and cursor badge. */
function _ptmCreateOverlays(caster, casterIndex, hand, spellDef, theme) {
  _ptmRemoveOverlays();

  // 1. Subtle viewport dim spotlight behind #party-panel
  const backdrop = document.createElement('div');
  backdrop.id = 'ptm-backdrop';
  document.body.appendChild(backdrop);

  // 2. Floating prompt banner
  const banner = document.createElement('div');
  banner.id = 'ptm-banner';
  const iconHtml = spellDef?.icon
    ? `<img class="ptm-banner-icon" src="${asset(spellDef.icon)}" alt="" />`
    : '';
  banner.innerHTML = `
    ${iconHtml}
    <div class="ptm-banner-text">
      <div class="ptm-banner-title">
        <span class="ptm-banner-spell">${spellDef?.name ?? 'Spell'}</span>
        <span class="ptm-banner-sep">—</span>
        <span>Choose a party member</span>
      </div>
      <div class="ptm-banner-hint">
        Click portrait or press <kbd>1</kbd>–<kbd>4</kbd> · Click slot again for Self · <kbd>Right-Click</kbd> / <kbd>Esc</kbd> to cancel
      </div>
    </div>
  `;
  document.body.appendChild(banner);

  // 3. Curved glowing SVG magic tether
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.id = 'ptm-tether-svg';
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <defs>
      <filter id="ptm-glow-filter" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="4.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <path id="ptm-tether-glow" fill="none" stroke="${theme.glow}" stroke-width="6" stroke-linecap="round" opacity="0.45" filter="url(#ptm-glow-filter)" />
    <path id="ptm-tether-core" fill="none" stroke="${theme.color}" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="7 7" opacity="0.95" />
    <circle id="ptm-tether-origin" r="4.5" fill="${theme.core}" stroke="${theme.glow}" stroke-width="2" />
    <circle id="ptm-tether-tip" r="5.5" fill="${theme.core}" stroke="${theme.glow}" stroke-width="2.5" opacity="0.9" />
  `;
  document.body.appendChild(svg);

  // 4. Floating cursor spell badge
  const badge = document.createElement('div');
  badge.id = 'ptm-cursor-badge';
  badge.innerHTML = `
    ${spellDef?.icon ? `<img class="ptm-cursor-badge-icon" src="${asset(spellDef.icon)}" alt="" />` : ''}
    <span class="ptm-cursor-badge-label">${spellDef?.name ?? 'Cast'}</span>
  `;
  document.body.appendChild(badge);
}

function _ptmRemoveOverlays() {
  document.getElementById('ptm-backdrop')?.remove();
  document.getElementById('ptm-banner')?.remove();
  document.getElementById('ptm-tether-svg')?.remove();
  document.getElementById('ptm-cursor-badge')?.remove();
}

/** Annotate party cards with [1-4] hotkey badges, contextual priority, and active slot glow. */
function _ptmAnnotateCards(caster, casterIndex, hand, spellDef) {
  const at = spellDef?.attackType;

  party.forEach((m, i) => {
    const card = document.getElementById(`member-${i}`);
    if (!card || m.isEmpty || m.isDead) return;

    // Hotkey pill badge [1]..[4] on portrait
    const portrait = card.querySelector('.portrait');
    if (portrait) {
      portrait.querySelector('.ptm-key-badge')?.remove();
      const keyBadge = document.createElement('span');
      keyBadge.className = 'ptm-key-badge';
      keyBadge.textContent = String(i + 1);
      portrait.appendChild(keyBadge);
    }

    // Contextual priority highlight
    let isPriority = false;
    let isLowPriority = false;
    let priorityLabel = null;

    if (at === ACTIONS.CURE_POISON) {
      if (_ptmHasActivePoison(m)) {
        isPriority = true;
        priorityLabel = 'POISONED';
      } else {
        isLowPriority = true;
      }
    } else if (at === ACTIONS.HEAL) {
      if ((m.hp ?? 0) < (m.hpMax ?? 0)) {
        isPriority = true;
      } else {
        isLowPriority = true;
      }
    } else if (at === ACTIONS.REJUVENATE) {
      if ((m.sp ?? 0) < (m.spMax ?? 100)) {
        isPriority = true;
      } else {
        isLowPriority = true;
      }
    }

    if (isPriority) card.classList.add('ptm-card--priority');
    if (isLowPriority) card.classList.add('ptm-card--low-priority');

    if (priorityLabel && portrait) {
      portrait.querySelector('.ptm-priority-pill')?.remove();
      const pill = document.createElement('span');
      pill.className = 'ptm-priority-pill';
      pill.textContent = priorityLabel;
      portrait.appendChild(pill);
    }
  });

  // Highlight the caster's clicked spell slot
  const activeSlotEl = _ptmGetSlotEl(casterIndex, hand);
  if (activeSlotEl) activeSlotEl.classList.add('ptm-active-slot');
  return activeSlotEl;
}

function _ptmClearCardAnnotations() {
  document.querySelectorAll('.ptm-key-badge, .ptm-priority-pill, .ptm-hover-tag, .ptm-bar-preview').forEach(el => el.remove());
  document.querySelectorAll('.member-card').forEach(card => {
    card.classList.remove('ptm-card--priority', 'ptm-card--low-priority', 'ptm-card--hovered');
  });
  document.querySelectorAll('.ptm-active-slot').forEach(el => el.classList.remove('ptm-active-slot'));
}

/** Clear hover preview bars & tags across all cards. */
function _ptmClearHoverPreview() {
  document.querySelectorAll('.ptm-hover-tag, .ptm-bar-preview').forEach(el => el.remove());
  document.querySelectorAll('.member-card.ptm-card--hovered').forEach(c => c.classList.remove('ptm-card--hovered'));
}

/** Render hover lift, tag, and projected HP/SP bar preview on the hovered living card. */
function _ptmSetHoveredMember(idx) {
  if (_ptmHoveredIdx === idx) return;
  _ptmHoveredIdx = idx;
  _ptmClearHoverPreview();

  const badgeLabel = document.querySelector('#ptm-cursor-badge .ptm-cursor-badge-label');
  if (!_partyTargetPending) return;
  const { caster, spellDef } = _partyTargetPending;

  if (idx === null || idx === undefined) {
    if (badgeLabel) badgeLabel.textContent = spellDef?.name ?? 'Cast';
    return;
  }

  const target = party[idx];
  const card = document.getElementById(`member-${idx}`);
  if (!target || target.isEmpty || target.isDead || !card) {
    if (badgeLabel) badgeLabel.textContent = spellDef?.name ?? 'Cast';
    return;
  }

  playSpellTargetHoverSound();
  card.classList.add('ptm-card--hovered');

  const preview = _ptmGetTargetPreview(caster, spellDef, target);
  if (badgeLabel) badgeLabel.textContent = preview.badge;

  // Floating "Cast on <Name> (+X HP)" tag on the hovered card
  const tag = document.createElement('div');
  tag.className = 'ptm-hover-tag';
  tag.textContent = preview.tag;
  card.appendChild(tag);

  // Projected HP / SP bar preview segment
  if (preview.barType === 'hp' && preview.gain > 0 && target.hpMax > 0) {
    const barEl = document.getElementById(`bar-hp-${idx}`);
    const track = barEl?.parentElement;
    if (track) {
      const startPct = Math.max(0, Math.min(100, (target.hp / target.hpMax) * 100));
      const gainPct  = Math.max(0, Math.min(100 - startPct, (preview.gain / target.hpMax) * 100));
      const seg = document.createElement('div');
      seg.className = 'ptm-bar-preview ptm-bar-preview--hp';
      seg.style.left = `${startPct}%`;
      seg.style.width = `${gainPct}%`;
      track.insertBefore(seg, barEl.nextSibling);
    }
  } else if (preview.barType === 'sp' && preview.gain > 0) {
    const spMax = target.spMax ?? 100;
    const barEl = document.getElementById(`bar-sp-${idx}`);
    const track = barEl?.parentElement;
    if (track && spMax > 0) {
      const startPct = Math.max(0, Math.min(100, ((target.sp ?? 0) / spMax) * 100));
      const gainPct  = Math.max(0, Math.min(100 - startPct, (preview.gain / spMax) * 100));
      const seg = document.createElement('div');
      seg.className = 'ptm-bar-preview ptm-bar-preview--sp';
      seg.style.left = `${startPct}%`;
      seg.style.width = `${gainPct}%`;
      track.insertBefore(seg, barEl.nextSibling);
    }
  }
}

/** Update tether SVG path and floating cursor badge position. */
function _ptmUpdateVisuals(clientX, clientY) {
  if (!_partyTargetPending) return;
  const { casterIndex, activeSlotEl } = _partyTargetPending;

  // Position floating cursor badge near pointer (keep within viewport)
  const badge = document.getElementById('ptm-cursor-badge');
  if (badge) {
    const bx = Math.min(window.innerWidth - 180, clientX + 20);
    const by = Math.min(window.innerHeight - 36, clientY + 18);
    badge.style.transform = `translate3d(${bx}px, ${by}px, 0)`;
  }

  // Compute tether origin (active slot center, fallback to caster portrait center)
  const originEl = activeSlotEl || document.querySelector(`#member-${casterIndex} .portrait`);
  if (!originEl) return;
  const oRect = originEl.getBoundingClientRect();
  const x1 = oRect.left + oRect.width / 2;
  const y1 = oRect.top + oRect.height / 2;

  // Compute tether end — snap to hovered living portrait center if hovering a card
  let x2 = clientX;
  let y2 = clientY;
  let snapped = false;
  if (_ptmHoveredIdx !== null) {
    const pEl = document.querySelector(`#member-${_ptmHoveredIdx} .portrait`);
    if (pEl) {
      const pRect = pEl.getBoundingClientRect();
      x2 = pRect.left + pRect.width / 2;
      y2 = pRect.top + pRect.height / 2;
      snapped = true;
    }
  }

  // Graceful upward quadratic arc
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const lift = Math.min(110, Math.max(26, dist * 0.22));
  const cx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - lift;
  const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;

  const glowPath = document.getElementById('ptm-tether-glow');
  const corePath = document.getElementById('ptm-tether-core');
  const originDot = document.getElementById('ptm-tether-origin');
  const tipDot = document.getElementById('ptm-tether-tip');
  if (glowPath) {
    glowPath.setAttribute('d', d);
    glowPath.setAttribute('stroke-width', snapped ? '8' : '5.5');
    glowPath.setAttribute('opacity', snapped ? '0.68' : '0.42');
  }
  if (corePath) {
    corePath.setAttribute('d', d);
    corePath.setAttribute('stroke-width', snapped ? '2.8' : '2.0');
  }
  if (originDot) {
    originDot.setAttribute('cx', x1.toFixed(1));
    originDot.setAttribute('cy', y1.toFixed(1));
  }
  if (tipDot) {
    tipDot.setAttribute('cx', x2.toFixed(1));
    tipDot.setAttribute('cy', y2.toFixed(1));
    tipDot.setAttribute('r', snapped ? '7' : '4.5');
  }
}

function _ptmOnMousemove(e) {
  _ptmLastPointer.x = e.clientX;
  _ptmLastPointer.y = e.clientY;

  const card = e.target?.closest?.('.member-card');
  const isEquipSlot = e.target?.closest?.('.equip-slot');
  let hoveredIdx = null;
  if (card && !isEquipSlot) {
    const idx = parseInt(card.id.split('-')[1], 10);
    const m = party[idx];
    if (m && !m.isDead && !m.isEmpty) hoveredIdx = idx;
  } else if (isEquipSlot && _partyTargetPending?.activeSlotEl === isEquipSlot) {
    // Hovering the active spell slot itself previews self-cast
    hoveredIdx = _partyTargetPending.casterIndex;
  }

  _ptmSetHoveredMember(hoveredIdx);
  _ptmUpdateVisuals(e.clientX, e.clientY);
}

function _enterPartyTargetMode(caster, casterIndex, hand, spellDef) {
  // Clean up any stale targeting session first
  if (_partyTargetPending) _exitPartyTargetMode(true);

  const theme = _getSpellTargetTheme(spellDef);
  document.body.style.setProperty('--ptm-color', theme.color);
  document.body.style.setProperty('--ptm-glow', theme.glow);
  document.body.style.setProperty('--ptm-soft', theme.soft);
  document.body.classList.add('party-targeting-mode');
  document.body.style.cursor = _buildSpellCursor(theme);

  const activeSlotEl = _ptmAnnotateCards(caster, casterIndex, hand, spellDef);
  _partyTargetPending = { caster, casterIndex, hand, spellDef, theme, activeSlotEl };
  _ptmHoveredIdx = null;

  _ptmCreateOverlays(caster, casterIndex, hand, spellDef, theme);
  _ptmUpdateVisuals(_ptmLastPointer.x, _ptmLastPointer.y);
  playSpellTargetReadySound();

  _ptmMousedownRef    = _ptmOnMousedown;
  _ptmKeydownRef      = _ptmOnKeydown;
  _ptmContextmenuRef  = _ptmOnContextmenu;
  _ptmMousemoveRef    = _ptmOnMousemove;
  document.addEventListener('mousedown',   _ptmMousedownRef,   { capture: true });
  document.addEventListener('keydown',     _ptmKeydownRef,     { capture: true });
  document.addEventListener('contextmenu', _ptmContextmenuRef, { capture: true });
  document.addEventListener('mousemove',   _ptmMousemoveRef,   { capture: true });
}

function _exitPartyTargetMode(silent = false) {
  if (!silent && _partyTargetPending) {
    playSpellTargetCancelSound();
  }
  _partyTargetPending = null;
  _ptmHoveredIdx = null;
  document.body.style.cursor = '';
  document.body.style.removeProperty('--ptm-color');
  document.body.style.removeProperty('--ptm-glow');
  document.body.style.removeProperty('--ptm-soft');
  document.body.classList.remove('party-targeting-mode');
  _ptmClearCardAnnotations();
  _ptmRemoveOverlays();
  if (_ptmMousedownRef)   document.removeEventListener('mousedown',   _ptmMousedownRef,   { capture: true });
  if (_ptmKeydownRef)     document.removeEventListener('keydown',     _ptmKeydownRef,     { capture: true });
  if (_ptmContextmenuRef) document.removeEventListener('contextmenu', _ptmContextmenuRef, { capture: true });
  if (_ptmMousemoveRef)   document.removeEventListener('mousemove',   _ptmMousemoveRef,   { capture: true });
}

function _ptmCastOnTarget(target) {
  if (!_partyTargetPending || !target || target.isDead || target.isEmpty) {
    _exitPartyTargetMode();
    return;
  }
  const { caster, casterIndex, hand, spellDef } = _partyTargetPending;
  _exitPartyTargetMode(true); // silent exit (cast sound will play)
  _executePartyMemberSpell(caster, casterIndex, hand, spellDef, target);
}

function _ptmOnMousedown(e) {
  if (e.button !== 0) return; // right-click handled by contextmenu

  const card        = e.target.closest('.member-card');
  const isEquipSlot = e.target.closest('.equip-slot');

  // Double-clicking / re-clicking the same active spell slot quick-casts on Self!
  if (isEquipSlot && _partyTargetPending?.activeSlotEl === isEquipSlot) {
    e.preventDefault();
    e.stopPropagation();
    document.addEventListener('click', _ptmSwallowClick, { capture: true, once: true });
    _ptmCastOnTarget(_partyTargetPending.caster);
    return;
  }

  if (card && !isEquipSlot) {
    e.preventDefault();
    e.stopPropagation();
    // Swallow the click that follows this mousedown/mouseup so inventory doesn't open
    document.addEventListener('click', _ptmSwallowClick, { capture: true, once: true });
    const idx    = parseInt(card.id.split('-')[1], 10);
    const target = party[idx];
    if (target && !target.isDead && !target.isEmpty) {
      _ptmCastOnTarget(target);
    } else {
      _exitPartyTargetMode();
    }
    return;
  }

  // Clicked somewhere other than a party card — cancel
  e.preventDefault();
  e.stopPropagation();
  _exitPartyTargetMode();
}

/** One-shot capture listener that eats the 'click' following a portrait mousedown. */
function _ptmSwallowClick(e) {
  e.stopPropagation();
  e.preventDefault();
}

function _ptmOnKeydown(e) {
  e.preventDefault();
  e.stopPropagation();

  // Number keys 1–4 immediately cast on that living party slot
  if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
    const idx = parseInt(e.key, 10) - 1;
    const target = party[idx];
    if (target && !target.isDead && !target.isEmpty) {
      _ptmCastOnTarget(target);
    } else {
      playSpellTargetCancelSound();
    }
    return;
  }

  _exitPartyTargetMode();
}

function _ptmOnContextmenu(e) {
  e.preventDefault();
  e.stopPropagation();
  _exitPartyTargetMode();
}

/** Dispatcher for party-wide spells — no target picker, applies to all living members. */
function _executePartySpell(caster, casterIndex, hand, spellDef) {
  const isWS = spellDef.isWeaponSkill;
  if (!isWS) {
    if (caster.mp < spellDef.mpCost) {
      showMessage(`${caster.name} does not have enough mana!`);
      return;
    }
    setMp(caster.id, caster.mp - spellDef.mpCost);
    lastAttackTimes[`${casterIndex}-spell-${spellDef.name}`] = performance.now();
  }

  if (hand.startsWith('skill')) {
    const cd = (spellDef.delay ?? 15) * 1000 * getSpellCooldownMultiplier(caster);
    _startSkillCooldownUI(casterIndex, performance.now() + cd, hand);
  }

  refreshPartyCards();
  playAction(spellDef.attackType, hand, casterIndex);
  _dispatchSpellVFX(spellDef.attackType);

  if (spellDef.attackType === ACTIONS.RESIST_POISON) {
    _executeResistPoison(caster, spellDef);
  } else if (spellDef.attackType === ACTIONS.RESIST_FEAR) {
    _executeResistFear(caster, spellDef);
  } else if (spellDef.attackType === ACTIONS.SHELL) {
    _executeShell(caster, spellDef);
  } else if (spellDef.attackType === ACTIONS.RESIST_FIRE) {
    _executeResistElement(caster, spellDef, 'Resist Fire', 'resist-fire');
  } else if (spellDef.attackType === ACTIONS.RESIST_ICE) {
    _executeResistElement(caster, spellDef, 'Resist Ice', 'resist-ice');
  } else if (spellDef.attackType === ACTIONS.RESIST_LIGHTNING) {
    _executeResistElement(caster, spellDef, 'Resist Lightning', 'resist-lightning');
  } else if (spellDef.attackType === ACTIONS.RESIST_WATER) {
    _executeResistElement(caster, spellDef, 'Resist Water', 'resist-water');
  }
}

function _executeResistElement(caster, spellDef, skillName, effectId) {
  const targets = party.filter(m => !m.isEmpty && !m.isDead);
  const duration = spellDef?.statusDuration ?? null;
  targets.forEach(m => applyStatusEffect(m.id, effectId, null, duration));

  showMessage(`${caster.name} casts <b>${skillName}</b> — the party is shielded!`, 2500);

  targets.forEach(m => {
    addLogEntry({
      time: Date.now(),
      type: 'skill',
      actor: caster.name,
      skillName: skillName,
      target: m.name,
    });
  });

  refreshPartyCards();
}

function _executeResistFear(caster, spellDef) {
  const targets = party.filter(m => !m.isEmpty && !m.isDead);
  const duration = spellDef?.statusDuration ?? null;
  targets.forEach(m => applyStatusEffect(m.id, 'resist-fear', null, duration));

  showMessage(`${caster.name} casts <b>Resist Fear</b> — the party is protected!`, 2500);

  targets.forEach(m => {
    addLogEntry({
      time: Date.now(),
      type: 'skill',
      actor: caster.name,
      skillName: 'Resist Fear',
      target: m.name,
    });
  });

  refreshPartyCards();
}

function _executeShell(caster, spellDef) {
  const targets = party.filter(m => !m.isEmpty && !m.isDead);
  const duration = spellDef?.statusDuration ?? null;
  targets.forEach(m => applyStatusEffect(m.id, 'shell', null, duration));

  showMessage(`${caster.name} casts <b>Shell</b> — the party is shielded from the elements!`, 2500);

  targets.forEach(m => {
    addLogEntry({
      time: Date.now(),
      type: 'skill',
      actor: caster.name,
      skillName: 'Shell',
      target: m.name,
    });
  });

  refreshPartyCards();
}

function _executeResistPoison(caster, spellDef) {
  const targets = party.filter(m => !m.isEmpty && !m.isDead);
  const duration = spellDef?.statusDuration ?? null;
  targets.forEach(m => applyStatusEffect(m.id, 'resist-poison', null, duration));

  showMessage(`${caster.name} casts <b>Resist Poison</b> — the party is protected!`, 2500);

  targets.forEach(m => {
    addLogEntry({
      time: Date.now(),
      type: 'skill',
      actor: caster.name,
      skillName: 'Resist Poison',
      target: m.name,
    });
  });

  refreshPartyCards();
}

/**
 * Dispatcher for AoE debuff spells that target nearby monsters (e.g. Sleep).
 * Finds all alive monsters within 1 grid square of the player and applies the
 * status effect from spellDef.attackType to each, gated by a resilience-based
 * resistance roll using spellDef.hitChance.
 */
function _executeAoEDebuffSpell(caster, casterIndex, hand, spellDef) {
  const isWS = spellDef.isWeaponSkill;
  if (!isWS) {
    if (caster.mp < spellDef.mpCost) {
      showMessage(`${caster.name} does not have enough mana!`);
      return;
    }
    setMp(caster.id, caster.mp - spellDef.mpCost);
    lastAttackTimes[`${casterIndex}-spell-${spellDef.name}`] = performance.now();
  }

  if (hand.startsWith('skill')) {
    const cd = (spellDef.delay ?? 15) * 1000 * getSpellCooldownMultiplier(caster);
    _startSkillCooldownUI(casterIndex, performance.now() + cd, hand);
  }

  refreshPartyCards();
  playAction(spellDef.attackType, hand, casterIndex);
  _dispatchSpellVFX(spellDef.attackType);

  // Determine the status effect to apply (same as the spell's attackType, e.g. 'sleep')
  const effectId = spellDef.attackType;
  const duration = spellDef.statusDuration ?? null; // null → use status-effects.json default

  // Collect all alive monsters within 1 grid square of the player on the current level
  const currentLevel = window.currentLevel ?? 0;
  const aoeTargets = monsters.filter(m =>
    m.alive && !m._frozen && isCritterUnlocked(m) &&
    (m.level ?? 1) === currentLevel &&
    Math.abs(m.gridRow - player.gridRow) <= 1 &&
    Math.abs(m.gridCol - player.gridCol) <= 1
  );

  if (aoeTargets.length === 0) {
    showMessage(`${caster.name} casts <b>${spellDef.name}</b> — but there are no nearby targets!`, 2000);
    return;
  }

  let hitCount = 0;
  aoeTargets.forEach(target => {
    const chance = calcControlSpellLandChance(caster, target, spellDef);
    if (Math.random() < chance) {
      applyMonsterStatusEffect(target.id, effectId, caster.name, duration);
      hitCount++;
    }
  });

  const total = aoeTargets.length;
  let outcomeMsg, logTarget;
  if (hitCount === 0) {
    outcomeMsg = `${caster.name} casts <b>${spellDef.name}</b> — all monsters resist!`;
    logTarget = `no monsters (all resisted)`;
  } else if (hitCount === total) {
    outcomeMsg = `${caster.name} casts <b>${spellDef.name}</b> — ${hitCount} monster${hitCount > 1 ? 's fall' : ' falls'} into slumber!`;
    logTarget = `all ${total} monster${total > 1 ? 's' : ''}`;
  } else {
    outcomeMsg = `${caster.name} casts <b>${spellDef.name}</b> — ${hitCount} of ${total} monsters succumb!`;
    logTarget = `${hitCount} of ${total} monsters`;
  }

  showMessage(outcomeMsg, 2500);
  addLogEntry({ time: Date.now(), type: 'skill', actor: caster.name, skillName: spellDef.name, target: logTarget });
}

/** Dispatcher for line-of-sight AoE spells (e.g. Incinerate). */
function _executeLineSpell(caster, casterIndex, hand, spellDef) {
  const isWS = spellDef.isWeaponSkill;
  if (!isWS) {
    if (caster.mp < spellDef.mpCost) {
      showMessage(`${caster.name} does not have enough mana!`);
      return;
    }
    setMp(caster.id, caster.mp - spellDef.mpCost);
    lastAttackTimes[`${casterIndex}-spell-${spellDef.name}`] = performance.now();
  }

  if (hand.startsWith('skill')) {
    const cd = (spellDef.delay ?? 15) * 1000 * getSpellCooldownMultiplier(caster);
    _startSkillCooldownUI(casterIndex, performance.now() + cd, hand);
  }

  refreshPartyCards();
  breakPartyUnseen(`${caster.name} attacks — the cloak of shadow disperses!`);

  playAction(spellDef.attackType, hand, casterIndex);
  _dispatchSpellVFX(spellDef.attackType);

  const maxRange = spellDef.range ?? 1;
  const hits = spellDef.hits ?? 2;
  const durationSec = spellDef.durationSec ?? 2;
  const intervalMs = (durationSec * 1000) / hits;

  let currentHit = 0;
  function triggerDamageHit() {
    if (currentHit >= hits) return;

    // Find monsters currently in the line (it might change each tick if they move)
    const targets = monsters.filter(m => m.alive && !m._frozen && isCritterUnlocked(m) && isInFrontOfPlayer(m.gridRow, m.gridCol, maxRange));

    if (targets.length === 0) {
      trySmashPropInFront(maxRange);
    }

    targets.forEach(target => {
      // Use attackMonster, passing spellDef as the faux weaponDef to carry the damage formula
      const result = attackMonster(target.id, caster, spellDef, spellDef.attackType);

      addLogEntry({
        time: Date.now(), actor: 'player', attacker: caster.name, target: result.monsterName || target.name,
        attackType: spellDef.attackType, hitChance: result.hitChance ?? 0, hit: result.hit, crit: result.crit,
        weaponBase: result.formula?.weaponBase ?? 0, statBonus: result.formula?.statBonus ?? 0,
        statLabel: result.formula?.statLabel ?? 'STR',
        statSoakPct: result.formula?.statSoakPct ?? 0,
        statSoakLabel: result.formula?.statSoakLabel ?? 'res',
        defence: result.formula?.defence ?? 0,
        preCritDamage: result.formula?.preCritDamage ?? 0, finalDamage: result.damage,
        critMultiplier: result.formula?.critMultiplier ?? 1,
        spellElement: result.formula?.spellElement ?? null,
      });
      _logAppliedEffects(caster.name, result.monsterName || target.name, result.stunned, result.appliedEffects);
    });

    currentHit++;
    if (currentHit < hits) setTimeout(triggerDamageHit, intervalMs);
  }

  triggerDamageHit();
}

/** Dispatcher for party-member targeted spells — routes to the correct handler. */
function _executePartyMemberSpell(caster, casterIndex, hand, spellDef, target) {
  const isWS = spellDef.isWeaponSkill;
  if (!isWS) {
    // MP check (deducted here, after the player has confirmed their target choice)
    if (caster.mp < spellDef.mpCost) {
      showMessage(`${caster.name} does not have enough mana!`);
      return;
    }
    setMp(caster.id, caster.mp - spellDef.mpCost);

    // Record cooldown so the slot greys out normally.
    // Use a per-member, per-spell-name key so the same spell on cooldown blocks all slots it's in.
    lastAttackTimes[`${casterIndex}-spell-${spellDef.name}`] = performance.now();
  }

  if (hand.startsWith('skill')) {
    const cd = (spellDef.delay ?? 15) * 1000 * getSpellCooldownMultiplier(caster);
    const ends = performance.now() + cd;
    if (spellDef.name === 'Heal') _healSkillCooldownEnds[casterIndex] = ends;
    _startSkillCooldownUI(casterIndex, ends, hand);
  }

  refreshPartyCards();

  // Play the spell animation
  playAction(spellDef.attackType, hand, casterIndex);
  _dispatchSpellVFX(spellDef.attackType);

  // Trigger luminous portrait impact ripple on the targeted party member
  const targetIdx = party.indexOf(target);
  if (targetIdx >= 0) {
    const theme = _getSpellTargetTheme(spellDef);
    flashPortraitSpellCast(targetIdx, theme.color, theme.glow);
  }

  if (spellDef.attackType === ACTIONS.CURE_POISON) {
    _executeCurePoison(caster, target);
  } else if (spellDef.attackType === ACTIONS.HEAL) {
    _executeHeal(caster, spellDef, target);
  } else if (spellDef.attackType === ACTIONS.REJUVENATE) {
    _executeRejuvenate(caster, spellDef, target);
  } else if (spellDef.attackType === ACTIONS.REGENERATE) {
    _executeRegenerate(caster, spellDef, target);
  }
}

function _executeRejuvenate(caster, spellDef, target) {
  const amount = Math.floor(resolveSpellMagnitude('Rejuvenate', spellDef, caster));
  const oldSp = target.sp;
  setSp(target.id, target.sp + amount);
  const actualHeal = target.sp - oldSp;
  const targetIdx = party.indexOf(target);

  if (actualHeal > 0) {
    showMemberSpHeal(targetIdx, actualHeal);
  } else if (targetIdx >= 0) {
    showMemberSpellPopup(targetIdx, 'Full SP', '#ffd85c');
  }

  addLogEntry({
    time: Date.now(),
    type: 'skill',
    actor: caster.name,
    skillName: 'Rejuvenate',
    target: target.name,
    finalDamage: -Math.round(actualHeal)
  });

  refreshPartyCards();
}

function _executeRegenerate(caster, spellDef, target) {
  const amount = resolveSpellMagnitude('Regeneration', spellDef, caster);

  applyStatusEffect(target.id, 'regeneration', -amount); // negative for healing

  const targetIdx = party.indexOf(target);
  if (targetIdx >= 0) showMemberSpellPopup(targetIdx, '+Regen', '#86f7b4');

  showMessage(`${caster.name} casts <b>Regeneration</b> on ${target.name}!`, 2500);

  addLogEntry({
    time: Date.now(),
    type: 'skill',
    actor: caster.name,
    skillName: 'Regeneration',
    target: target.name,
  });

  refreshPartyCards();
}

function _executeHeal(caster, spellDef, target) {
  const amount = Math.floor(resolveSpellMagnitude('Heal', spellDef, caster));
  const oldHp = target.hp;
  setHp(target.id, target.hp + amount);
  const actualHeal = target.hp - oldHp;
  const targetIdx = party.indexOf(target);

  if (actualHeal > 0) {
    showMemberHeal(targetIdx, actualHeal);
  } else if (targetIdx >= 0) {
    showMemberSpellPopup(targetIdx, 'Full HP', '#5ef59b');
  }

  addLogEntry({
    time: Date.now(),
    type: 'skill',
    actor: caster.name,
    skillName: 'Heal',
    target: target.name,
    finalDamage: -Math.round(actualHeal)
  });

  refreshPartyCards();
}

function _executeCurePoison(caster, target) {
  const hadPoison = target.activeDebuffs?.some(
    d => d.effectId === 'poison' && performance.now() < d.expiresAt
  );

  let amount = 0;
  if (caster.skills) {
    caster.skills.forEach(skill => {
      const name = typeof skill === 'string' ? skill : skill.name;
      if (name === 'Lifewarden') {
        const skillDef = SKILLS_DATA['Lifewarden'];
        amount += (skillDef?.magnitude ?? 1);
      }
    });
  }

  amount += getStanceCureHealBonus(caster);

  const oldHp = target.hp;
  if (amount > 0) {
    setHp(target.id, target.hp + amount);
  }
  const actualHeal = target.hp - oldHp;

  // Strip all poison stacks from the target
  if (target.activeDebuffs) {
    target.activeDebuffs = target.activeDebuffs.filter(d => d.effectId !== 'poison');
  }

  const targetIdx = party.indexOf(target);
  if (targetIdx >= 0) {
    if (hadPoison) {
      showMemberSpellPopup(targetIdx, 'Cured!', '#42f5d1');
    } else if (actualHeal <= 0) {
      showMemberSpellPopup(targetIdx, 'Purified', '#42f5d1');
    }
    if (actualHeal > 0) {
      showMemberHeal(targetIdx, actualHeal);
    }
  }

  let msg = hadPoison
    ? `${caster.name} casts <b>Cure Poison</b> on ${target.name} — venom purged!`
    : `${caster.name} casts <b>Cure Poison</b> on ${target.name}.`;

  if (amount > 0) {
    msg += ` Restored ${amount} HP!`;
  }

  showMessage(msg, 2500);

  addLogEntry({
    time: Date.now(),
    type: 'skill',
    actor: caster.name,
    skillName: 'Cure Poison',
    target: target.name,
    finalDamage: amount > 0 ? -amount : 0
  });

  refreshPartyCards();
}

// ─────────────────────────────────────────────
//  USE HAND  — triggered from party panel
// ─────────────────────────────────────────────
/**
 * Called when a player clicks a hand slot on the party panel during dungeon view.
 * Looks up the item in that slot, plays the action animation, and applies
 * damage to the nearest living monster.
 *
 * Damage formula:  baseDamage + hero.stats.strength - monster.defence
 *
 * @param {number} memberIndex  — 0-3
 * @param {'left'|'right'} hand
 */
function _showDamagePopup(slotEl, damage, isCrit) {
  const popup = document.createElement('span');
  popup.className = 'damage-popup' + (isCrit ? ' damage-popup--crit' : '');
  popup.textContent = `-${damage}`;
  slotEl.appendChild(popup);
  setTimeout(() => popup.remove(), 900);
}

/** Returns the alive monster closest to the player along the forward ray, up to maxRange cells. */
function _closestMonsterInFront(maxRange) {
  const currentLevel = window.currentLevel ?? 0;
  const inFront = monsters.filter(t =>
    t.alive && !t._frozen && isCritterUnlocked(t) &&
    (t.level ?? 1) === currentLevel &&
    isInFrontOfPlayer(t.gridRow, t.gridCol, maxRange)
  );
  if (inFront.length === 0) return null;
  return inFront.reduce((best, t) => {
    const td = Math.abs(t.gridRow - player.gridRow) + Math.abs(t.gridCol - player.gridCol);
    const bd = Math.abs(best.gridRow - player.gridRow) + Math.abs(best.gridCol - player.gridCol);
    return td < bd ? t : best;
  });
}

/**
 * Logs separate status-effect entries for effects applied to a monster by an
 * attack (stun from shield-bash, poison from weapon on-hit, etc.).
 * These go to the Effects tab in the battle log.
 */
function _logAppliedEffects(attackerName, targetName, stunned, appliedEffects) {
  if (stunned) {
    addLogEntry({
      time: Date.now(),
      type: 'status-effect',
      actor: 'player',
      attacker: attackerName,
      target: targetName,
      effectId: 'stunned',
      effectName: 'Stun',
    });
  }
  (appliedEffects ?? []).forEach(effectId => {
    if (effectId === 'lifesteal') return; // lifesteal is not a debuff to show
    const def = STATUS_EFFECT_DEFS[effectId];
    addLogEntry({
      time: Date.now(),
      type: 'status-effect',
      actor: 'player',
      attacker: attackerName,
      target: targetName,
      effectId,
      effectName: def?.name ?? effectId,
      effectColor: def?.color ?? null,
    });
  });
}

export function useHand(memberIndex, hand, silent = false) {
  const m = party[memberIndex];
  if (!m) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    if (!silent) showMessage(`${m.name} cannot act!`);
    return;
  }

  const isSkillSlotHand = hand === 'skill' || hand === 'skill2' || hand === 'skill3' || hand === 'skill4' || hand === 'skill5' || hand === 'skill6';
  const slotKeyMap = { left: 'leftHand', right: 'rightHand', skill: 'skill', skill2: 'skill2', skill3: 'skill3', skill4: 'skill4', skill5: 'skill5', skill6: 'skill6' };
  const slotKey = slotKeyMap[hand] ?? 'leftHand';
  const item = m.equipment?.[slotKey];

  const def = item ? getItemDef(item.name) : null;

  // Empty hand → punch; items with no attackType (e.g. Shield) → no action
  // Skill slots with empty item show "nothing equipped" message (handled in useSkillSlot)
  const attackType = item ? (def?.attackType ?? null) : (isSkillSlotHand ? null : ACTIONS.PUNCH);
  if (!attackType) return;

  // Cooldown validation
  const isBothHands = !isSkillSlotHand && def?.slot === 'bothHands';
  let delaySec = def?.delay ?? 2;

  // Whirlwind buff: double attack speed (half delay)
  const ww = skillsState.whirlwind;
  if (ww.active && ww.actorName === m.name && performance.now() < ww.expiresAt) {
    delaySec *= skillsState.whirlwind.magnitude;
  }

  // Status effect attack speed penalty (e.g. Slow debuff)
  delaySec *= getActionDelayMultiplier(m, def);

  // SpellSurge stance: reduce cooldown for any spell (mana cost > 0)
  if ((def?.mpCost ?? 0) > 0) {
    delaySec *= getSpellCooldownMultiplier(m);
  }

  // Check cooldown timer
  // A 'bothHands' weapon is driven by the left or right hand click but acts as
  // one cooldown, we only care about its primary slot timer (left).
  // Spells use a per-member, per-spell-name key that is slot-independent so the
  // same spell equipped in multiple slots shares one cooldown.
  const isSpellSlot = def?.slot === 'spell';
  const baseKey = isBothHands ? `${memberIndex}-left`
    : isSkillSlotHand ? `${memberIndex}-skill`
    : `${memberIndex}-${hand}`;
  const timeKey = isSpellSlot ? `${memberIndex}-spell-${item.name}` : baseKey;
  const now = performance.now();
  if (lastAttackTimes[timeKey]) {
    if (now - lastAttackTimes[timeKey] < delaySec * 1000) {
      return; // Attempted to attack while on cooldown
    }
  }

  // Dead members cannot act.
  if (m.isDead) return;

  // Spells that target a single party member need a target picker before executing.
  // We intercept here — after cooldown/dead checks — but before the monster-targeting path.
  // Skip during auto-attack (silent mode) — these require manual targeting.
  if (def?.target === 'party-member') {
    if (!silent) _enterPartyTargetMode(m, memberIndex, hand, def);
    return;
  }

  // Spells that target the whole party execute immediately without a target picker.
  if (def?.target === 'party') {
    _executePartySpell(m, memberIndex, hand, def);
    return;
  }

  // AoE debuff spells targeting nearby monsters (e.g. Sleep).
  if (def?.target === 'monsters-aoe') {
    _executeAoEDebuffSpell(m, memberIndex, hand, def);
    return;
  }

  // Line-of-sight AoE spells (e.g. Incinerate).
  if (def?.target === 'monsters-line') {
    _executeLineSpell(m, memberIndex, hand, def);
    return;
  }

  const isRanged = attackType === ACTIONS.SHOOT || attackType === ACTIONS.FIREBALL || attackType === ACTIONS.FROSTBOLT || attackType === ACTIONS.WATERBOLT || attackType === ACTIONS.LIGHTNINGBOLT || attackType === ACTIONS.HOLYBOLT || attackType === ACTIONS.DARKBOLT || attackType === ACTIONS.BANISHMENT || attackType === 'incinerate';
  const isBuff = attackType === ACTIONS.REGENERATE;

  // Back-row members can only melee if their front partner is dead (stepped up).
  // canMelee() centralises this logic — see combat-rules.js.
  if (!isRanged && !isBuff && !canMelee(party, memberIndex)) {
    if (!silent) showMessage(`${m.name} is in the back row — only ranged attacks can reach the enemy!`);
    return;
  }

  // Ammo requirement check for bows and crossbows
  if (def?.weaponType === 'bow' || def?.weaponType === 'crossbow') {
    const ammoItem = m.equipment?.ammo;
    const ammoDef = ammoItem ? getItemDef(ammoItem.name) : null;
    if (def.weaponType === 'bow') {
      if (!ammoDef || ammoDef.ammoType !== 'arrow') {
        if (!silent) showMessage(`${m.name} needs arrows equipped to use the ${def.name}!`);
        return;
      }
    } else if (def.weaponType === 'crossbow') {
      if (!ammoDef || ammoDef.ammoType !== 'bolt') {
        if (!silent) showMessage(`${m.name} needs bolts equipped to use the ${def.name}!`);
        return;
      }
    }
  }

  const maxRange = MAGICAL_BOLT_ATTACK_TYPES.has(attackType)
    ? BOLT_MAX_RANGE
    : (isRanged ? 4 : 1);

  // Find the alive monster closest to the player that is directly in front
  const target = isBuff ? null : _closestMonsterInFront(maxRange);

  // Set the cooldown timer and force HUD re-render.
  // If `bothHands` weapon (e.g., Greatsword), set the cooldown for left hand, 
  // which is correctly polled by both HUD visual slots.

  // Apply mana cost if applicable
  const mpCost = def?.mpCost ?? 0;
  const isSpell = mpCost > 0; // spells / fireballs cost mana, not stamina
  if (isSpell) {
    if (m.mp < mpCost) {
      if (!silent) showMessage(`${m.name} does not have enough mana!`);
      return;
    }
    setMp(m.id, m.mp - mpCost);
  }

  // Physical attacks cost 5 SP per staminaDrain level; spells and skills do not.
  // Scaled by the stamina-drain knob (separate from attack speed) so SP pressure
  // can be tuned independently of swing pace.
  // Whirlwind / War Dance buff: also prevents SP drain
  let spCost = 5 * (def?.staminaDrain ?? 1) * getPartyStaminaDrainScale();

  // Apply Conservator passive reductions (15% per node, stacks additively up to 45%)
  if (!isSpell && def?.weaponType && m.skills?.length) {
    let reduction = 0;
    for (const skill of m.skills) {
      const name = typeof skill === 'string' ? skill : skill.name;
      const skillDef = SKILLS_DATA[name];
      if (skillDef?.isPassive && skillDef.effectType === 'weaponStaminaReduction' && skillDef.weaponType === def.weaponType) {
        reduction += skillDef.magnitude || 0;
      }
    }
    if (reduction > 0) spCost = Math.max(0, spCost * (1 - reduction));
  }

  // War Dance: removes the whole party's stamina cost to attack while active.
  const wdActive = skillsState.warDance.active && now < skillsState.warDance.expiresAt;

  if (wdActive) {
    spCost = 0;
  }

  if (!isSpell && spCost > 0 && m.sp < spCost) {
    if (!silent) showMessage(`${m.name} is too exhausted to attack!`);
    return;
  }

  lastAttackTimes[timeKey] = now;
  if (!isSpell && spCost > 0) setSp(m.id, m.sp - spCost);
  refreshPartyCards();

  // Attacking breaks the Unseen buff
  breakPartyUnseen(`${m.name} attacks — the cloak of shadow disperses!`);

  // Resolve ammo + primary element up front so the slash trail can be tinted
  // before the swing fires.
  const ammoItem = m.equipment?.ammo;
  const ammoDef = ammoItem ? getItemDef(ammoItem.name) : null;
  const relicItem = m.equipment?.relic;
  const relicDef = relicItem ? (relicItem.elementalDamage ? relicItem : getItemDef(relicItem.name)) : null;
  const primaryElement = getPrimaryAttackElement(def, ammoDef, relicDef);
  const isCombusting = !isSpell && skillsState.combust?.active && skillsState.combust?.actorName === m.name && now < skillsState.combust.expiresAt;
  const swipeElement = isCombusting ? 'fire' : primaryElement;

  // Play the visual + audio animation regardless of whether a target exists
  playAction(attackType, hand, memberIndex, swipeElement, def);
  if (isSpell || isBuff) _dispatchSpellVFX(attackType, target);
  else if (attackType === ACTIONS.SHOOT) _dispatchShootVFX(target, def, ammoDef, memberIndex, swipeElement);

  if (isBuff) {
    // Legacy global buffs handled here.
    // Regeneration is now targeted, but if we add other untargeted buffs
    // they could go here. For now, we'll just return.
    return;
  }

  if (!target) {
    const hitFrozen = !isSpell && tryHitFrozenMonsterInFront(maxRange, attackType);
    if (!hitFrozen) {
      trySmashPropInFront(maxRange);
    }
    return;
  }

  // Pass character object + weapon def; hit chance and damage are resolved in combat-rules.js
  const result = attackMonster(target.id, m, def, attackType, ammoDef, !!item?.hq);

  addLogEntry({
    time: Date.now(),
    actor: 'player',
    attacker: m.name,
    target: result.monsterName || target.name,
    attackType,
    hitChance: result.hitChance ?? 0,
    hit: result.hit,
    crit: result.crit,
    weaponBase: result.formula?.weaponBase ?? 0,
    statBonus: result.formula?.statBonus ?? 0,
    statLabel: result.formula?.statLabel ?? 'STR',
    statSoakPct: result.formula?.statSoakPct ?? 0,
    statSoakLabel: result.formula?.statSoakLabel ?? 'vit',
    defence: result.formula?.defence ?? 0,
    damageReduction: result.formula?.damageReduction ?? 0,
    preCritDamage: result.formula?.preCritDamage ?? 0,
    finalDamage: result.damage,
    critMultiplier: result.formula?.critMultiplier ?? 1,
    stunned: result.stunned ?? false,
    poisoned: result.poisoned ?? false,
    sundered: result.sundered ?? false,
    ammoModifier: result.formula?.ammoModifier ?? null,
    berserkMultiplier: result.formula?.berserkMultiplier ?? 1.0,
    warcryMultiplier: result.formula?.warcryMultiplier ?? 1.0,
    elementalBreakdown: result.formula?.elementalBreakdown ?? null,
    spellElement: result.formula?.spellElement ?? null,
  });

  // Log any status effects applied to the monster as separate entries → Effects tab
  _logAppliedEffects(m.name, result.monsterName || target.name, result.stunned, result.appliedEffects);

  // Double Attack Effect
  const da = skillsState.doubleAttack;
  const hasDA = (da.active && da.actorName === m.name && now < da.expiresAt) || hasStanceDoubleAttack(m);
  if (hasDA) {
    // For ranged attacks the 150ms rapid-fire feel is fine; melee animations run
    // ~400ms so we wait long enough for the first swing to visually complete.
    const daDelay = attackType === ACTIONS.SHOOT ? 150 : 450;
    setTimeout(() => {
      // Deduct stamina for the second hit (spells/spCost=0/ww/wdActive exempt)
      if (!isSpell && spCost > 0) {
        if (m.sp < spCost) return; // exhausted before second hit fires
        setSp(m.id, m.sp - spCost);
        refreshPartyCards();
      }
      let daResult, daTarget;
      if (!target.alive) {
        // Find a new target if the first one died
        daTarget = _closestMonsterInFront(maxRange);
        if (daTarget) {
          daResult = attackMonster(daTarget.id, m, def, attackType, ammoDef, !!item?.hq);
          playAction(attackType, hand, memberIndex, swipeElement, def);
          if (isSpell || isBuff) _dispatchSpellVFX(attackType, daTarget);
          else if (attackType === ACTIONS.SHOOT) _dispatchShootVFX(daTarget, def, ammoDef, memberIndex, swipeElement);
        }
      } else {
        daTarget = target;
        daResult = attackMonster(target.id, m, def, attackType, ammoDef, !!item?.hq);
        playAction(attackType, hand, memberIndex, swipeElement, def);
        if (isSpell || isBuff) _dispatchSpellVFX(attackType, daTarget);
        else if (attackType === ACTIONS.SHOOT) _dispatchShootVFX(daTarget, def, ammoDef, memberIndex, swipeElement);
      }
      if (daResult) {
        addLogEntry({
          time: Date.now(),
          actor: 'player',
          attacker: m.name,
          target: daResult.monsterName || daTarget.name,
          attackType,
          hitChance: daResult.hitChance ?? 0,
          hit: daResult.hit,
          crit: daResult.crit,
          weaponBase: daResult.formula?.weaponBase ?? 0,
          statBonus: daResult.formula?.statBonus ?? 0,
          statLabel: daResult.formula?.statLabel ?? 'STR',
          statSoakPct: daResult.formula?.statSoakPct ?? 0,
          statSoakLabel: daResult.formula?.statSoakLabel ?? 'vit',
          defence: daResult.formula?.defence ?? 0,
          damageReduction: daResult.formula?.damageReduction ?? 0,
          preCritDamage: daResult.formula?.preCritDamage ?? 0,
          finalDamage: daResult.damage,
          critMultiplier: daResult.formula?.critMultiplier ?? 1,
          stunned: daResult.stunned ?? false,
          poisoned: daResult.poisoned ?? false,
          sundered: daResult.sundered ?? false,
          ammoModifier: daResult.formula?.ammoModifier ?? null,
          berserkMultiplier: daResult.formula?.berserkMultiplier ?? 1.0,
          warcryMultiplier: daResult.formula?.warcryMultiplier ?? 1.0,
        });
        _logAppliedEffects(m.name, daResult.monsterName || daTarget.name, daResult.stunned, daResult.appliedEffects);
      }
    }, daDelay);
  }

  if (!result.hit) {
    return;
  }


  if (result.killed && !window.arenaState?.active) {
    showMessage(`${m.name} ${result.crit ? 'obliterates' : 'slays'} the ${target.name} for ${result.damage} dmg!`);
  }
  // Hit/crit feedback is shown by CSS2DObject popups above the monster — no toast needed
}

// ─────────────────────────────────────────────
//  WEAPON SKILLS
// ─────────────────────────────────────────────
// A weapon skill is a special, data-driven attack attached to some weapons and
// shields via a `weaponSkill` block in the item JSON. It is triggered by
// right-clicking the item's slot in the party panel, fires a single augmented
// attack (extra elemental damage, optional guaranteed stun + dedicated VFX),
// then enters a long independent cooldown so it cannot be spammed.
//
//   item.weaponSkill = {
//     name: "Lightning Strike",      // shown in the battle log / toast
//     cooldownMs: 60000,             // independent of the weapon's attack delay
//     vfx: "lightning-strike",       // → _dispatchWeaponSkillVFX
//     elementalDamage: { ... },      // added on top of the weapon's normal stats
//     guaranteedStun: true           // optional — forces a shield-bash stun
//   }
//
// The cooldown timestamp is stored in `lastAttackTimes` under
// `${memberIndex}-${hand}-wskill` so the party HUD can read it for the slot
// indicator. Like all attack cooldowns it is ephemeral (not saved).
const DEFAULT_WEAPON_SKILL_COOLDOWN_MS = 60000;

/** Returns the weaponSkill cooldown key for a member's hand slot. */
export function weaponSkillCooldownKey(memberIndex, hand) {
  return `${memberIndex}-${hand}-wskill`;
}

export function useWeaponSkill(memberIndex, hand) {
  const m = party[memberIndex];
  if (!m || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot act!`);
    return;
  }

  const slotKey = hand === 'right' ? 'rightHand' : 'leftHand';
  const item = m.equipment?.[slotKey];
  const def = item ? getItemDef(item.name) : null;
  const ws = def?.weaponSkill;
  if (!ws) return; // no weapon skill on this item

  // A weapon skill can either augment the weapon's own attack (extra elemental
  // damage / guaranteed stun via `elementalDamage`/`guaranteedStun`), or cast an
  // existing spell by name (`spell`) exactly as this member would — same
  // magnitude formula, element, etc. — just with no mana cost.
  const spellSource = ws.spell ? getItemDef(ws.spell) : null;
  const sourceDef = spellSource ?? def;
  const attackType = sourceDef?.attackType ?? null;
  if (!attackType) return;

  const now = performance.now();

  // Independent weapon-skill cooldown.
  const cdKey = weaponSkillCooldownKey(memberIndex, hand);
  const cooldownMs = ws.cooldownMs ?? DEFAULT_WEAPON_SKILL_COOLDOWN_MS;
  if (lastAttackTimes[cdKey] && now - lastAttackTimes[cdKey] < cooldownMs) {
    const remainingSec = Math.max(1, Math.ceil((cooldownMs - (now - lastAttackTimes[cdKey])) / 1000));
    showMessage(`${ws.name} is recharging (${remainingSec}s)!`);
    return;
  }

  // Also gated by the weapon's normal attack cooldown: if you couldn't swing the
  // weapon right now, you can't fire its skill either. Mirrors the effective
  // delay computed in useHand (whirlwind / war dance / attack-speed modifiers).
  let normalDelaySec = def.delay ?? 2;
  const ww = skillsState.whirlwind;
  if (ww.active && ww.actorName === m.name && now < ww.expiresAt) normalDelaySec *= ww.magnitude;
  normalDelaySec *= getActionDelayMultiplier(m, def);
  const normalKey = `${memberIndex}-${hand}`;
  if (lastAttackTimes[normalKey] && now - lastAttackTimes[normalKey] < normalDelaySec * 1000) {
    showMessage(`${def.name} is still recovering from its last attack!`);
    return;
  }

  // Ranged attack types (incl. damage spells) reach the back rows; melee skills
  // require a front-row position (or a stepped-up back-row member).
  const isRanged = attackType === ACTIONS.SHOOT || attackType === ACTIONS.FIREBALL || attackType === ACTIONS.FROSTBOLT || attackType === ACTIONS.WATERBOLT || attackType === ACTIONS.LIGHTNINGBOLT || attackType === ACTIONS.HOLYBOLT || attackType === ACTIONS.DARKBOLT || attackType === ACTIONS.BANISHMENT || attackType === 'incinerate';
  
  if (spellSource) {
    const skillDef = { ...spellSource, mpCost: 0, isWeaponSkill: true };

    if (spellSource.target === 'party') {
      lastAttackTimes[cdKey] = now;
      refreshPartyCards();
      breakPartyUnseen(`${m.name} unleashes ${ws.name} — the cloak of shadow disperses!`);
      showWeaponSkillCallout(m.name, def);
      playWeaponSkillSound(def, { hitIndex: 0, totalHits: 1, isSpell: true });
      _executePartySpell(m, memberIndex, hand, skillDef);
      return;
    }

    if (spellSource.target === 'party-member') {
      lastAttackTimes[cdKey] = now;
      refreshPartyCards();
      breakPartyUnseen(`${m.name} unleashes ${ws.name} — the cloak of shadow disperses!`);
      showWeaponSkillCallout(m.name, def);
      playWeaponSkillSound(def, { hitIndex: 0, totalHits: 1, isSpell: true });
      _enterPartyTargetMode(m, memberIndex, hand, skillDef);
      return;
    }

    if (spellSource.target === 'monsters-aoe') {
      lastAttackTimes[cdKey] = now;
      refreshPartyCards();
      breakPartyUnseen(`${m.name} unleashes ${ws.name} — the cloak of shadow disperses!`);
      showWeaponSkillCallout(m.name, def);
      playWeaponSkillSound(def, { hitIndex: 0, totalHits: 1, isSpell: true });
      _executeAoEDebuffSpell(m, memberIndex, hand, skillDef);
      return;
    }

    if (spellSource.target === 'monsters-line') {
      lastAttackTimes[cdKey] = now;
      refreshPartyCards();
      breakPartyUnseen(`${m.name} unleashes ${ws.name} — the cloak of shadow disperses!`);
      showWeaponSkillCallout(m.name, def);
      playWeaponSkillSound(def, { hitIndex: 0, totalHits: 1, isSpell: true });
      _executeLineSpell(m, memberIndex, hand, skillDef);
      return;
    }
  }

  if (!isRanged && !canMelee(party, memberIndex)) {
    showMessage(`${m.name} is in the back row — can't reach the enemy!`);
    return;
  }

  const wsRange = MAGICAL_BOLT_ATTACK_TYPES.has(attackType)
    ? BOLT_MAX_RANGE
    : (isRanged ? 4 : 1);
  const target = _closestMonsterInFront(wsRange);

  // Start the cooldown immediately and refresh the HUD so the indicator flips.
  lastAttackTimes[cdKey] = now;
  refreshPartyCards();
  showWeaponSkillCallout(m.name, def);

  breakPartyUnseen(`${m.name} unleashes ${ws.name} — the cloak of shadow disperses!`);

  // Build the definition used for this attack. Everything is sourced from the
  // JSON so numbers/effects can be tweaked without code changes.
  let skillDef;
  if (spellSource) {
    // Spell-based: cast the spell exactly as this member would, but free.
    // mpCost 0 means no mana is drained while the magnitude formula (e.g.
    // intelligence) still resolves against the caster's own stats.
    skillDef = { ...spellSource, mpCost: 0, isWeaponSkill: true };
  } else {
    // Elemental-rider: the weapon's normal stats plus the skill's extra
    // elemental damage and any guaranteed-stun / guaranteed-crit flags.
    const mergedElemental = { ...(def.elementalDamage ?? {}) };
    for (const [elemId, amount] of Object.entries(ws.elementalDamage ?? {})) {
      mergedElemental[elemId] = (mergedElemental[elemId] ?? 0) + amount;
    }
    skillDef = {
      ...def,
      elementalDamage: mergedElemental,
      guaranteedStun: ws.guaranteedStun ?? def.guaranteedStun ?? false,
      guaranteedCrit: ws.guaranteedCrit ?? def.guaranteedCrit ?? false,
      guaranteedHit: ws.guaranteedHit ?? def.guaranteedHit ?? false,
      lifeSteal: ws.lifeSteal ?? 0,
      lifeStealMaxHpPct: ws.lifeStealMaxHpPct ?? 0,
      inflict: ws.inflict ?? null,
      isWeaponSkill: true,
    };
  }

  const ammoItem = m.equipment?.ammo;
  const ammoDef = ammoItem ? getItemDef(ammoItem.name) : null;
  const relicItem = m.equipment?.relic;
  const relicDef = relicItem ? (relicItem.elementalDamage ? relicItem : getItemDef(relicItem.name)) : null;
  const swipeElement = getPrimaryAttackElement(skillDef, ammoDef, relicDef);

  // Spell-based skills cast the spell `ws.hits` times (default 1). Extra casts
  // are staggered by `ws.interHitDelayMs` so each beam visibly fires one after
  // another (each replays the cast animation + sound + VFX), retargeting if the
  // current foe dies mid-volley.
  if (spellSource) {
    const casts = Math.max(1, ws.hits ?? 1);
    const performCast = (castTarget, castIndex) => {
      if (!ws.hideAttackAnim) playAction(attackType, hand, memberIndex, swipeElement);
      playWeaponSkillSound(def, { hitIndex: castIndex, totalHits: casts, isSpell: true });
      _dispatchSpellVFX(attackType, castTarget);
      if (!castTarget) {
        trySmashPropInFront(wsRange);
        return;
      }
      const result = attackMonster(castTarget.id, m, skillDef, attackType, ammoDef, !!item?.hq);
      _logWeaponSkillHit(m, ws, attackType, result, castTarget, false);
      _logAppliedEffects(m.name, result.monsterName || castTarget.name, result.stunned, result.appliedEffects);
    };

    const interCastDelay = ws.interHitDelayMs ?? 350;
    performCast(target, 0);
    for (let i = 1; i < casts; i++) {
      setTimeout(() => {
        let t = target;
        if (!t || !t.alive) t = _closestMonsterInFront(wsRange);
        performCast(t, i);
      }, interCastDelay * i);
    }
    return;
  }

  // Rider-style skills fire one augmented swing per hit. `ws.hits` > 1 staggers
  // additional swings (greataxe triple-attack, dagger flurry); each plays its
  // own empowered swing animation + sound + VFX and retargets if the current foe dies.
  const hits = Math.max(1, ws.hits ?? 1);
  const wsAccentColorHex = getWeaponSkillColorHex(def);
  const performStrike = (strikeTarget, hitIndex) => {
    // `hideAttackAnim` lets a skill replace the weapon's normal swing with its
    // own VFX (e.g. a fire line instead of an arrow).
    if (!ws.hideAttackAnim) {
      playAction(attackType, hand, memberIndex, swipeElement, def, {
        isWeaponSkill: true,
        hitIndex,
        totalHits: hits,
        accentColorHex: wsAccentColorHex,
      });
      if (attackType === ACTIONS.SHOOT) _dispatchShootVFX(strikeTarget, def, ammoDef, memberIndex, swipeElement);
    }
    playWeaponSkillSound(def, { hitIndex, totalHits: hits, isSpell: false });
    _dispatchWeaponSkillVFX(ws.vfx, strikeTarget, def);
    if (!strikeTarget) {
      if (!tryHitFrozenMonsterInFront(isRanged ? 4 : 1, attackType)) {
        trySmashPropInFront(isRanged ? 4 : 1);
      }
      return;
    }
    const result = attackMonster(strikeTarget.id, m, skillDef, attackType, ammoDef, !!item?.hq);
    _logWeaponSkillHit(m, ws, attackType, result, strikeTarget, true);
    _logAppliedEffects(m.name, result.monsterName || strikeTarget.name, result.stunned, result.appliedEffects);
  };

  // Match the double-attack stagger so each swing visually completes first.
  const interHitDelay = attackType === ACTIONS.SHOOT ? 150 : 450;
  performStrike(target, 0);
  for (let i = 1; i < hits; i++) {
    setTimeout(() => {
      let t = target;
      if (!t || !t.alive) t = _closestMonsterInFront(isRanged ? 4 : 1);
      performStrike(t, i);
    }, interHitDelay * i);
  }
}

// Emits the battle-log entry for a single weapon-skill hit. `isRider` tags the
// hit as physical (Attacks filter); spell-based skills fall through to Magic.
function _logWeaponSkillHit(m, ws, attackType, result, target, isRider) {
  addLogEntry({
    time: Date.now(),
    actor: 'player',
    attacker: m.name,
    target: result.monsterName || target.name,
    attackType,
    hitChance: result.hitChance ?? 0,
    hit: result.hit,
    crit: result.crit,
    weaponBase: result.formula?.weaponBase ?? 0,
    statBonus: result.formula?.statBonus ?? 0,
    statLabel: result.formula?.statLabel ?? 'STR',
    statSoakPct: result.formula?.statSoakPct ?? 0,
    statSoakLabel: result.formula?.statSoakLabel ?? 'vit',
    defence: result.formula?.defence ?? 0,
    damageReduction: result.formula?.damageReduction ?? 0,
    preCritDamage: result.formula?.preCritDamage ?? 0,
    finalDamage: result.damage,
    critMultiplier: result.formula?.critMultiplier ?? 1,
    stunned: result.stunned ?? false,
    poisoned: result.poisoned ?? false,
    sundered: result.sundered ?? false,
    ammoModifier: result.formula?.ammoModifier ?? null,
    berserkMultiplier: result.formula?.berserkMultiplier ?? 1.0,
    warcryMultiplier: result.formula?.warcryMultiplier ?? 1.0,
    elementalBreakdown: result.formula?.elementalBreakdown ?? null,
    spellElement: result.formula?.spellElement ?? null,
    specialName: ws.name,
    weaponSkill: isRider,
  });
}

// ─────────────────────────────────────────────
//  AUTO-ATTACK TICK
// ─────────────────────────────────────────────
// How long after a weapon's cooldown expires before auto-attack fires (ms).
const AUTO_EXTRA_DELAY_MS = 1000;
// How much later the right hand fires vs the left when both are ready (ms).
const AUTO_STAGGER_MS = 600;

// Per "memberIndex-hand" scheduled fire timestamp.
const autoNextFireAt = {};

// Call once per frame per front-row member when auto-attack is active and a
// monster is in melee range.  All timing / cooldown logic lives here so that
// main.js doesn't need weapon definitions.
export function tickAutoAttack(memberIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) return;

  _tickAutoHand(memberIndex, 'left',  0);
  _tickAutoHand(memberIndex, 'right', AUTO_STAGGER_MS);
}

// Reset scheduled timers (e.g. when auto-attack is toggled off).
export function clearAutoAttackTimers() {
  for (const k of Object.keys(autoNextFireAt)) delete autoNextFireAt[k];
}

function _tickAutoHand(memberIndex, hand, staggerOffsetMs) {
  const key = `${memberIndex}-${hand}`;
  const now = performance.now();

  // ── Phase 2: a fire is already scheduled — check if it's time ──
  if (autoNextFireAt[key] !== undefined) {
    if (now >= autoNextFireAt[key]) {
      delete autoNextFireAt[key];
      useHand(memberIndex, hand, true);
    }
    return;
  }

  // ── Phase 1: no fire scheduled — check if cooldown has expired ──
  const m = party[memberIndex];
  const slotKey = hand === 'left' ? 'leftHand' : 'rightHand';
  const item = m.equipment?.[slotKey];
  const def = item ? getItemDef(item.name) : null;
  const attackType = item ? (def?.attackType ?? null) : ACTIONS.PUNCH;
  if (!attackType) return; // passive item (plain shield) or empty slot with no punch intent

  const isBothHands = def?.slot === 'bothHands';
  if (hand === 'right' && isBothHands) return; // bothHands weapon is driven by left only

  // Compute effective weapon delay (mirrors logic in useHand)
  let delaySec = def?.delay ?? 2;
  const ww = skillsState.whirlwind;
  if (ww.active && ww.actorName === m.name && now < ww.expiresAt) delaySec *= ww.magnitude;
  delaySec *= getActionDelayMultiplier(m, def);

  const isSpellSlot = def?.slot === 'spell';
  const baseKey = isBothHands ? `${memberIndex}-left` : `${memberIndex}-${hand}`;
  const timeKey = isSpellSlot ? `${memberIndex}-spell-${item.name}` : baseKey;

  const lastFire = lastAttackTimes[timeKey] ?? 0;
  if (now < lastFire + delaySec * 1000) return; // still on cooldown

  // Cooldown just expired — schedule fire after extra delay + stagger offset
  autoNextFireAt[key] = now + AUTO_EXTRA_DELAY_MS + staggerOffsetMs;
}

// ─────────────────────────────────────────────
//  AUTO-RANGE-ATTACK TICK
// ─────────────────────────────────────────────
// Mirrors AUTO-ATTACK TICK but only fires when the relevant hand holds a bow
// or crossbow.  Uses its own schedule map so it never collides with melee
// auto-attack timers.

const autoRangeNextFireAt = {};

// Call once per frame per party member when auto-range-attack is active and a
// monster is within ranged range.
export function tickAutoRangeAttack(memberIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) return;

  _tickAutoRangeHand(memberIndex, 'left',  0);
  _tickAutoRangeHand(memberIndex, 'right', AUTO_STAGGER_MS);
}

// Reset ranged scheduled timers (e.g. when auto-range-attack is toggled off).
export function clearAutoRangeAttackTimers() {
  for (const k of Object.keys(autoRangeNextFireAt)) delete autoRangeNextFireAt[k];
}

// True when either active hand holds a bow or crossbow. Used by the main loop to
// decide whether a member's auto-attack should fire ranged (any row) or melee
// (front row only).
export function memberHasRangedWeapon(memberIndex) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return false;
  for (const slotKey of ['leftHand', 'rightHand']) {
    const item = m.equipment?.[slotKey];
    if (!item) continue;
    const def = getItemDef(item.name);
    if (def && (def.weaponType === 'bow' || def.weaponType === 'crossbow')) return true;
  }
  return false;
}

function _tickAutoRangeHand(memberIndex, hand, staggerOffsetMs) {
  const key = `${memberIndex}-${hand}`;
  const now = performance.now();

  // ── Phase 2: a fire is already scheduled — check if it's time ──
  if (autoRangeNextFireAt[key] !== undefined) {
    if (now >= autoRangeNextFireAt[key]) {
      delete autoRangeNextFireAt[key];
      useHand(memberIndex, hand, true);
    }
    return;
  }

  // ── Phase 1: no fire scheduled — check weapon type and cooldown ──
  const m = party[memberIndex];
  const slotKey = hand === 'left' ? 'leftHand' : 'rightHand';
  const item = m.equipment?.[slotKey];
  const def = item ? getItemDef(item.name) : null;

  // Only trigger for bow or crossbow weapons
  if (!def || (def.weaponType !== 'bow' && def.weaponType !== 'crossbow')) return;

  const attackType = def.attackType ?? null;
  if (!attackType) return;

  const isBothHands = def.slot === 'bothHands';
  if (hand === 'right' && isBothHands) return; // bothHands weapon driven by left only

  // Compute effective weapon delay (mirrors logic in useHand)
  let delaySec = def.delay ?? 2;
  const ww = skillsState.whirlwind;
  if (ww.active && ww.actorName === m.name && now < ww.expiresAt) delaySec *= ww.magnitude;
  delaySec *= getActionDelayMultiplier(m, def);

  const baseKey = isBothHands ? `${memberIndex}-left` : `${memberIndex}-${hand}`;
  const lastFire = lastAttackTimes[baseKey] ?? 0;
  if (now < lastFire + delaySec * 1000) return; // still on cooldown

  // Cooldown just expired — schedule fire after the human-feel delay
  autoRangeNextFireAt[key] = now + AUTO_EXTRA_DELAY_MS + staggerOffsetMs;
}

// ─────────────────────────────────────────────
//  USE SKILL  — dispatcher + per-skill implementations
// ─────────────────────────────────────────────

// ── Skill cooldown/duration/magnitude values loaded from data/skills.json ──
const HUNTERS_EYE_COOLDOWN_MS = SKILLS_DATA["Hunter's Eye"].cooldownMs;
const SANCTUARY_COOLDOWN_MS = SKILLS_DATA['Sanctuary'].cooldownMs;
const SANCTUARY_DURATION_MS = SKILLS_DATA['Sanctuary'].durationMs;
const HOLY_RADIANCE_COOLDOWN_MS = SKILLS_DATA['Holy Radiance'].cooldownMs;
const ENTANGLE_COOLDOWN_MS = SKILLS_DATA['Entangle'].cooldownMs;
const ENTANGLE_DURATION_MS = SKILLS_DATA['Entangle'].durationMs;
const SUNDER_ARMOR_COOLDOWN_MS = SKILLS_DATA['Sunder Armor'].cooldownMs;
const SUNDER_ARMOR_DURATION_MS = SKILLS_DATA['Sunder Armor'].durationMs;

let _huntersEyeCooldownEnd = 0;
let _sanctuaryCooldownEnd = 0;
let _holyRadianceCooldownEnd = 0;
let _sanctuaryExpireTimer = null;

let _entangleCooldownEnd = 0;
let _entangleExpireTimer = null;

let _sunderArmorCooldownEnd = 0;
let _sunderArmorExpireTimer = null;

// ── Action Slot Picker ────────────────────────────────────────────────────────
let _pickerCtx = null; // { memberIndex, slotKey }

function openActionSlotPicker(memberIndex, slotKey) {
  const m = party[memberIndex];
  if (!m || m.isEmpty || m.isDead) return;
  _pickerCtx = { memberIndex, slotKey };

  const overlay = document.getElementById('action-slot-picker-overlay');
  const title = document.getElementById('action-slot-picker-title');
  const body = document.getElementById('action-slot-picker-body');
  if (!overlay || !body) return;

  title.textContent = `${m.name} — Equip Action Slot`;
  _renderActionSlotPickerBody();
  overlay.classList.remove('action-slot-picker-hidden');
}

function _renderActionSlotPickerBody() {
  const ctx = _pickerCtx;
  if (!ctx) return;
  const m = party[ctx.memberIndex];
  if (!m) return;
  _ensureActionSlotTypes(m);
  const body = document.getElementById('action-slot-picker-body');
  if (!body) return;
  body.innerHTML = '';

  const slotType = m.actionSlotTypes[ctx.slotKey] ?? 'any';

  // ── Slot-type selector ────────────────────────────────────────────
  const selectorWrap = document.createElement('div');
  selectorWrap.className = 'asp-type-selector';
  const selectorLabel = document.createElement('div');
  selectorLabel.className = 'asp-type-selector-label';
  selectorLabel.textContent = 'Slot Type';
  selectorWrap.appendChild(selectorLabel);
  const chips = document.createElement('div');
  chips.className = 'asp-type-chips';
  for (const t of SLOT_TYPE_ORDER) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'asp-type-chip' + (t === slotType ? ' active' : '');
    const icon = SPELL_TYPE_ICONS[t];
    chip.innerHTML = icon
      ? `<span style="color:${icon.color}">${icon.symbol}</span> ${SLOT_TYPE_LABELS[t]}`
      : SLOT_TYPE_LABELS[t];
    chip.addEventListener('click', () => {
      if (t === slotType) return;
      // Auto-unequip current item if it doesn't match the new type
      const current = m.equipment?.[ctx.slotKey];
      if (current && t !== 'any') {
        const kind = _classifySlotItem(current);
        const matches =
          (t === 'potion' && kind === 'potion') ||
          (t === 'skill' && kind === 'skill') ||
          (kind === 'spell-' + t);
        if (!matches) {
          if (!_evictSlotItem(m, ctx.slotKey)) return;
        }
      }
      m.actionSlotTypes[ctx.slotKey] = t;
      refreshPartyCards();
      _renderActionSlotPickerBody();
    });
    chips.appendChild(chip);
  }
  selectorWrap.appendChild(chips);
  body.appendChild(selectorWrap);

  const div = document.createElement('div');
  div.className = 'asp-divider';
  body.appendChild(div);

  // ── Filtered, sorted item list ────────────────────────────────────
  const sections = []; // [{label, items, kind}]
  if (slotType === 'any') {
    const potions = _filteredPotions(m);
    const skills = _filteredSkills(m);
    if (potions.length) sections.push({ label: 'Potions', items: potions, kind: 'potion' });
    if (skills.length) sections.push({ label: 'Skills', items: skills, kind: 'skill' });
    for (const t of ['direct-damage', 'healing', 'buff', 'debuff']) {
      const spells = _filteredSpellsByType(m, t);
      if (spells.length) {
        const icon = SPELL_TYPE_ICONS[t];
        sections.push({ label: SLOT_TYPE_LABELS[t], items: spells, kind: 'spell', icon });
      }
    }
  } else if (slotType === 'potion') {
    const items = _filteredPotions(m);
    if (items.length) sections.push({ label: 'Potions', items, kind: 'potion' });
  } else if (slotType === 'skill') {
    const items = _filteredSkills(m);
    if (items.length) sections.push({ label: 'Skills', items, kind: 'skill' });
  } else {
    const items = _filteredSpellsByType(m, slotType);
    if (items.length) sections.push({ label: SLOT_TYPE_LABELS[slotType], items, kind: 'spell', icon: SPELL_TYPE_ICONS[slotType] });
  }

  let firstSection = true;
  for (const section of sections) {
    if (!firstSection) {
      const d = document.createElement('div');
      d.className = 'asp-divider';
      body.appendChild(d);
    }
    firstSection = false;
    const hdr = document.createElement('div');
    hdr.className = 'asp-section-header';
    hdr.textContent = section.label;
    body.appendChild(hdr);
    for (const item of section.items) {
      const row = document.createElement('div');
      row.className = 'asp-item';
      const def = item.slot === 'spell' ? null : getItemDef(item.name);
      const iconSrc = item.icon || def?.icon || null;
      if (iconSrc) {
        const iconWrap = document.createElement('div');
        iconWrap.className = 'asp-item-icon';
        const img = document.createElement('img');
        img.src = asset(iconSrc);
        img.alt = item.name;
        iconWrap.appendChild(img);
        if (item.hq) {
          const badge = document.createElement('div');
          badge.className = 'hq-badge';
          badge.textContent = '★';
          iconWrap.appendChild(badge);
        }
        row.appendChild(iconWrap);
      }
      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.hq ? hqDisplayName(item.name) : item.name;
      row.appendChild(nameSpan);
      const kind = section.kind;
      row.addEventListener('click', () => {
        const cx = _pickerCtx;
        if (!cx) return;
        const member = party[cx.memberIndex];
        if (!member) return;
        if (kind === 'potion') {
          const invIdx = member.inventory.findIndex(inv => inv && inv.name === item.name);
          if (invIdx === -1) { closeActionSlotPicker(); return; }
          const displaced = member.equipment[cx.slotKey];
          member.equipment[cx.slotKey] = item;
          if (displaced && getItemDef(displaced.name)?.type === 'potion') {
            member.inventory[invIdx] = displaced;
          } else {
            member.inventory[invIdx] = null;
          }
        } else if (kind === 'spell') {
          const prev = member.equipment[cx.slotKey];
          if (prev && getItemDef(prev.name)?.type === 'potion') {
            const free = member.inventory.indexOf(null);
            if (free !== -1) member.inventory[free] = prev;
          }
          member.equipment[cx.slotKey] = { name: item.name, slot: 'spell' };
          playItemSound('spell-assigned');
        } else {
          const prev = member.equipment[cx.slotKey];
          if (prev && getItemDef(prev.name)?.type === 'potion') {
            const free = member.inventory.indexOf(null);
            if (free !== -1) member.inventory[free] = prev;
          }
          member.equipment[cx.slotKey] = { name: item.name, slot: 'skill', icon: item.icon };
        }
        refreshPartyCards();
        closeActionSlotPicker();
      });
      body.appendChild(row);
    }
  }

  if (!sections.length) {
    const empty = document.createElement('div');
    empty.className = 'asp-item';
    empty.style.color = '#5a4a28';
    empty.textContent = 'Nothing available for this slot type.';
    body.appendChild(empty);
  }
}

function closeActionSlotPicker() {
  _pickerCtx = null;
  const overlay = document.getElementById('action-slot-picker-overlay');
  if (overlay) overlay.classList.add('action-slot-picker-hidden');
}

// ── Dispatcher ────────────────────────────────────────────────────────────────
function useSkillSlot(memberIndex, slotKey) {
  const m = party[memberIndex];
  if (!m || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot act!`);
    return;
  }
  const item = m.equipment?.[slotKey];
  if (!item) {
    // Empty slot — open picker
    openActionSlotPicker(memberIndex, slotKey);
    return;
  }
  // Check if it's a potion
  const itemDef = getItemDef(item.name);
  if (itemDef?.type === 'potion') {
    if (!itemDef.partyPotion) breakPartyUnseen(`${m.name} uses an item — the cloak of shadow disperses!`);
    if (_applyPotionEffect(m, item)) {
      m.equipment[slotKey] = null;
    }
    refreshPartyCards();
    return;
  }
  // Check if it's a spell (spells can be placed in any skill slot)
  const isSpell = m.spells?.some(s => s.name === item.name);
  if (isSpell) {
    // Route through useHand using slotKey as the virtual hand
    useHand(memberIndex, slotKey);
  } else {
    // It's a skill — route through useSkill dispatch
    if (slotKey === 'skill') {
      useSkill(memberIndex);
    } else {
      const orig = m.equipment.skill;
      m.equipment.skill = item;
      useSkill(memberIndex);
      m.equipment.skill = orig;
    }
  }
}

function useSkill(memberIndex) {
  const m = party[memberIndex];
  if (!m || m.isDead) return;
  if (hasEffectFlag(m, 'preventsAction')) {
    showMessage(`${m.name} cannot use skills!`);
    return;
  }

  const skill = m.equipment?.skill;
  if (!skill) {
    showMessage(`${m.name} has no skill equipped!`);
    return;
  }

  if (skill.name === "Hunter's Eye") { _useHuntersEye(m, memberIndex); return; }
  if (skill.name === 'Arcane Appraisal') { _useHuntersEye(m, memberIndex); return; }
  if (skill.name === 'Sanctuary') { _useSanctuary(m, memberIndex); return; }
  if (skill.name === 'Holy Radiance') { _useHolyRadiance(m, memberIndex); return; }
  if (skill.name === 'Arcane Lantern') { _useArcaneLantern(m, memberIndex); return; }
  if (skill.name === 'Miners Light') { _useMinersLight(m, memberIndex); return; }
  if (skill.name === 'Runic Scholar') { _useRunicScholar(m, memberIndex); return; }
  if (skill.name === 'Mana Tap') { _useManaTap(m, memberIndex); return; }
  if (skill.name === 'Entangle') { _useEntangle(m, memberIndex); return; }
  if (skill.name === 'Sunder Armor') { _useSunderArmor(m, memberIndex); return; }
  if (skill.name === 'Berserk') { _useBerserk(m, memberIndex); return; }
  if (skill.name === 'Combust') { _useCombust(m, memberIndex); return; }
  if (skill.name === 'Warcry') { _useWarcry(m, memberIndex); return; }
  if (skill.name === 'Whirlwind') { _useWhirlwind(m, memberIndex); return; }
  if (skill.name === 'War Dance') { _useWarDance(m, memberIndex); return; }
  if (skill.name === 'True Shot') { _useTrueShot(m, memberIndex); return; }
  if (skill.name === 'Double Attack') { _useDoubleAttack(m, memberIndex); return; }
  if (skill.name === 'Rampart') { _useRampart(m, memberIndex); return; }
  if (skill.name === 'Lay Trap') { _useLayTrap(m, memberIndex); return; }
  if (skill.name === 'Heal') { _useHealSkill(m, memberIndex); return; }

  playSkillSound('magic');
  triggerDefaultSkillEffect();

  const def = getItemDef(skill.name);
  if (def && def.delay) {
    lastAttackTimes[`${memberIndex}-skill-${skill.name}`] = performance.now();
    _startSkillCooldownUI(memberIndex, performance.now() + (def.delay * 1000));
  }

  showMessage(`${m.name} uses ${skill.name}! (Skill logic not yet implemented)`);
}

// ── Hunter's Eye (Elrond) ──────────────────────────────────────────────────
function _useHuntersEye(member, memberIndex) {
  const skillName = member.equipment.skill.name;
  // Always allow manual deactivation
  if (getHuntersEyeTargetId() !== null) {
    setHuntersEyeTarget(null);
    showMessage(`${member.name} lowers ${skillName}.`);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName });
    return;
  }

  const now = performance.now();
  if (now < _huntersEyeCooldownEnd) {
    const remaining = Math.ceil((_huntersEyeCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#f0b040">${skillName}</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const target = getInRangeMonster();
  if (!target) {
    showMessage(`<span style="color:#f0b040">${skillName}</span> — no enemy in range. Engage a monster first!`, 2500);
    return;
  }

  const def = getItemDef(skillName);
  const delayMs = (def?.delay ?? 60) * 1000;
  _huntersEyeCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-${skillName}`] = now;
  setHuntersEyeTarget(target.id);
  playSkillSound('hunters-eye');
  triggerHuntersEyeEffect();
  showMessage(`<span style="color:#f0b040">${skillName}</span> — ${member.name} reads the ${target.name}!`, 2500);
  addLogEntry({ type: 'skill', actor: member.name, skillName });
  _startSkillCooldownUI(memberIndex, _huntersEyeCooldownEnd);
}

// ── Entangle (Elara) ──────────────────────────────────────────────────────
function _useEntangle(member, memberIndex) {
  const now = performance.now();
  if (now < _entangleCooldownEnd) {
    const remaining = Math.ceil((_entangleCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#80ff80">Entangle</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const target = getInRangeMonster();
  if (!target) {
    showMessage(`<span style="color:#80ff80">Entangle</span> — no enemy in range. Engage a monster first!`, 2500);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const entangleDurationMs = ENTANGLE_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.entangle.active = true;
  skillsState.entangle.targetId = target.id;
  skillsState.entangle.expiresAt = now + entangleDurationMs;
  skillsState.entangle.magnitude = resolveSkillMagnitude('Entangle', SKILLS_DATA['Entangle'], member);
  _entangleCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Entangle`] = now;

  playSkillSound('magic');
  triggerEntangleEffect();
  const entangleDelayStr = skillsState.entangle.magnitude.toFixed(1);
  showMessage(
    `<span style="color:#80ff80">✦ Entangle</span> — ${member.name} roots the ${target.name}! Monster attack delay ×${entangleDelayStr} for 30s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Entangle', target: target.name, note: `Atk Spd ×½ for ${Math.round(entangleDurationMs / 1000)}s` });

  // Force the label visible immediately on the target monster
  const entangleTarget = monsters.find(x => x.id === target.id);
  if (entangleTarget?.entangleLabel) entangleTarget.entangleLabel.visible = true;

  if (_entangleExpireTimer) clearTimeout(_entangleExpireTimer);
  _entangleExpireTimer = setTimeout(() => {
    skillsState.entangle.active = false;
    skillsState.entangle.targetId = null;
    if (entangleTarget?.entangleLabel) entangleTarget.entangleLabel.visible = false;
    showMessage(`<span style="color:#80ff80">Entangle</span> fades — the roots wither away.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Entangle' });
    _entangleExpireTimer = null;
  }, entangleDurationMs);

  _startSkillCooldownUI(memberIndex, _entangleCooldownEnd);
}

// ── Sunder Armor (Thorek) ──────────────────────────────────────────────────
function _useSunderArmor(member, memberIndex) {
  const now = performance.now();
  if (now < _sunderArmorCooldownEnd) {
    const remaining = Math.ceil((_sunderArmorCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#ff8080">Sunder Armor</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const target = getInRangeMonster();
  if (!target) {
    showMessage(`<span style="color:#ff8080">Sunder Armor</span> — no enemy in range. Engage a monster first!`, 2500);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const sunderArmorDurationMs = SUNDER_ARMOR_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.sunderArmor.active = true;
  skillsState.sunderArmor.targetId = target.id;
  skillsState.sunderArmor.expiresAt = now + sunderArmorDurationMs;
  skillsState.sunderArmor.magnitude = resolveSkillMagnitude('Sunder Armor', SKILLS_DATA['Sunder Armor'], member);
  _sunderArmorCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Sunder Armor`] = now;

  playSkillSound('render');
  triggerSunderArmorEffect();
  const sunderPct = Math.round((1 - skillsState.sunderArmor.magnitude) * 100);
  showMessage(
    `<span style="color:#ff8080">✦ Sunder Armor</span> — ${member.name} crushes the ${target.name}! Defence reduced by ${sunderPct}% for 30s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Sunder Armor', target: target.name, note: `DEF/RES ×½ for ${Math.round(sunderArmorDurationMs / 1000)}s` });

  // Force the label visible immediately on the target monster
  const targetMonster = monsters.find(x => x.id === target.id);
  if (targetMonster?.sunderLabel) targetMonster.sunderLabel.visible = true;

  if (_sunderArmorExpireTimer) clearTimeout(_sunderArmorExpireTimer);
  _sunderArmorExpireTimer = setTimeout(() => {
    skillsState.sunderArmor.active = false;
    skillsState.sunderArmor.targetId = null;
    if (targetMonster?.sunderLabel) targetMonster.sunderLabel.visible = false;
    showMessage(`<span style="color:#ff8080">Sunder Armor</span> fades — the armor naturally mends.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Sunder Armor' });
    _sunderArmorExpireTimer = null;
  }, sunderArmorDurationMs);

  _startSkillCooldownUI(memberIndex, _sunderArmorCooldownEnd);
}

// ── Berserk (Korg) ─────────────────────────────────────────────────────────
const BERSERK_COOLDOWN_MS = SKILLS_DATA['Berserk'].cooldownMs;
const BERSERK_DURATION_MS = SKILLS_DATA['Berserk'].durationMs;
let _berserkCooldownEnd = 0;
let _berserkExpireTimer = null;

function _useBerserk(member, memberIndex) {
  const now = performance.now();
  if (now < _berserkCooldownEnd) {
    const remaining = Math.ceil((_berserkCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#ff5050">Berserk</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const berserkDurationMs = BERSERK_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.berserk.active = true;
  skillsState.berserk.actorName = member.name;
  skillsState.berserk.expiresAt = now + berserkDurationMs;
  skillsState.berserk.magnitude = resolveSkillMagnitude('Berserk', SKILLS_DATA['Berserk'], member);
  _berserkCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Berserk`] = now;

  playSkillSound('berserk');
  triggerBerserkEffect();
  const berserkPct = Math.round((skillsState.berserk.magnitude - 1) * 100);
  showMessage(
    `<span style="color:#ff5050">✦ Berserk</span> — ${member.name} roars in fury! Damage +${berserkPct}% for 30s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Berserk' });

  if (_berserkExpireTimer) clearTimeout(_berserkExpireTimer);
  _berserkExpireTimer = setTimeout(() => {
    skillsState.berserk.active = false;
    skillsState.berserk.actorName = null;
    showMessage(`<span style="color:#ff5050">Berserk</span> fades — the rage subsides.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Berserk' });
    _berserkExpireTimer = null;
  }, berserkDurationMs);

  _startSkillCooldownUI(memberIndex, _berserkCooldownEnd);
}

// ── Combust (Korg) ─────────────────────────────────────────────────────────
const COMBUST_COOLDOWN_MS = SKILLS_DATA['Combust'].cooldownMs;
const COMBUST_DURATION_MS = SKILLS_DATA['Combust'].durationMs;
let _combustCooldownEnd = 0;
let _combustExpireTimer = null;

function _useCombust(member, memberIndex) {
  const now = performance.now();
  if (now < _combustCooldownEnd) {
    const remaining = Math.ceil((_combustCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#ff6a00">Combust</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 120) * 1000;
  const combustDurationMs = COMBUST_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.combust.active = true;
  skillsState.combust.actorName = member.name;
  skillsState.combust.expiresAt = now + combustDurationMs;
  _combustCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Combust`] = now;

  playSkillSound('combust');
  triggerCombustEffect();
  showMessage(
    `<span style="color:#ff6a00">✦ Combust</span> — ${member.name} ignites! +50% fire resist, +10 fire damage for 30s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Combust', note: '+50% fire res, +10 fire dmg for 30s' });

  if (_combustExpireTimer) clearTimeout(_combustExpireTimer);
  _combustExpireTimer = setTimeout(() => {
    skillsState.combust.active = false;
    skillsState.combust.actorName = null;
    showMessage(`<span style="color:#ff6a00">Combust</span> fades — the flames extinguish.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Combust' });
    _combustExpireTimer = null;
  }, combustDurationMs);

  _startSkillCooldownUI(memberIndex, _combustCooldownEnd);
}

// ── Warcry (Korg) ──────────────────────────────────────────────────────────
const WARCRY_COOLDOWN_MS = SKILLS_DATA['Warcry']?.cooldownMs ?? 60000;
const WARCRY_DURATION_MS = SKILLS_DATA['Warcry']?.durationMs ?? 30000;
let _warcryCooldownEnd = 0;
let _warcryExpireTimer = null;

function _useWarcry(member, memberIndex) {
  const now = performance.now();
  if (now < _warcryCooldownEnd) {
    const remaining = Math.ceil((_warcryCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#ffcc00">Warcry</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const warcryDurationMs = WARCRY_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.warcry.active = true;
  skillsState.warcry.expiresAt = now + warcryDurationMs;
  skillsState.warcry.magnitude = resolveSkillMagnitude('Warcry', SKILLS_DATA['Warcry'], member);
  _warcryCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Warcry`] = now;

  playSkillSound('berserk'); // reuse berserk roar for now
  triggerWarcryEffect();
  const warcryPct = Math.round((skillsState.warcry.magnitude - 1) * 100);
  showMessage(
    `<span style="color:#ffcc00">✦ Warcry</span> — ${member.name} inspires the party! Damage +${warcryPct}% for 30s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Warcry' });

  if (_warcryExpireTimer) clearTimeout(_warcryExpireTimer);
  _warcryExpireTimer = setTimeout(() => {
    skillsState.warcry.active = false;
    showMessage(`<span style="color:#ffcc00">Warcry</span> fades — the inspiration passes.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Warcry' });
    _warcryExpireTimer = null;
  }, warcryDurationMs);

  _startSkillCooldownUI(memberIndex, _warcryCooldownEnd);
}

// ── Sanctuary (Alaric) ────────────────────────────────────────────────────
function _useSanctuary(member, memberIndex) {
  const now = performance.now();
  if (now < _sanctuaryCooldownEnd) {
    const remaining = Math.ceil((_sanctuaryCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#f0d080">Sanctuary</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 120) * 1000;
  const sanctuaryDurationMs = SANCTUARY_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  // Activate the buff — magnitude resolved from the caster's current stats
  skillsState.sanctuary.active = true;
  skillsState.sanctuary.expiresAt = now + sanctuaryDurationMs;
  skillsState.sanctuary.magnitude = resolveSkillMagnitude('Sanctuary', SKILLS_DATA['Sanctuary'], member);
  _sanctuaryCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Sanctuary`] = now;

  playSkillSound('holy');
  triggerSanctuaryEffect();
  const sanctuaryReductionPct = Math.min(skillsState.sanctuary.magnitude, 100);
  showMessage(
    `<span style="color:#f0d080">✦ Sanctuary</span> — ${member.name} shields the party! Damage −${sanctuaryReductionPct}% for 60s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Sanctuary' });

  // Auto-expire the visual when the 60s buff ends
  if (_sanctuaryExpireTimer) clearTimeout(_sanctuaryExpireTimer);
  _sanctuaryExpireTimer = setTimeout(() => {
    skillsState.sanctuary.active = false;
    showMessage(`<span style="color:#f0d080">Sanctuary</span> fades — the shield dissipates.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Sanctuary' });
    _sanctuaryExpireTimer = null;
  }, sanctuaryDurationMs);

  _startSkillCooldownUI(memberIndex, _sanctuaryCooldownEnd);
  refreshPartyCards(); // update status-effect banners immediately
}

// ── Holy Radiance (Alaric) ────────────────────────────────────────────────
function _useHolyRadiance(member, memberIndex) {
  const now = performance.now();
  if (now < _holyRadianceCooldownEnd) {
    const remaining = Math.ceil((_holyRadianceCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#f8f8a0">Holy Radiance</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 120) * 1000;
  _holyRadianceCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Holy Radiance`] = now;

  const holyRadianceHeal = resolveSkillMagnitude('Holy Radiance', SKILLS_DATA['Holy Radiance'], member);
  let healed = 0;
  party.forEach((m, i) => {
    if (!m.isEmpty && !m.isDead && m.hp < m.hpMax) {
      const before = m.hp;
      setHp(m.id, Math.min(m.hp + holyRadianceHeal, m.hpMax));
      const actualHeal = m.hp - before;
      if (actualHeal > 0) {
        showMemberHeal(i, actualHeal);
        addLogEntry({ time: Date.now(), type: 'skill', actor: member.name, skillName: 'Holy Radiance', target: m.name, finalDamage: -Math.round(actualHeal) });
        healed++;
      }
    }
  });

  if (healed > 0) {
    playSkillSound('holy');
    triggerHolyRadianceEffect();
  }

  _startSkillCooldownUI(memberIndex, _holyRadianceCooldownEnd);
}

// ── Arcane Lantern (Ashar) ───────────────────────────────────────────────
const ARCANE_LANTERN_COOLDOWN_MS = SKILLS_DATA['Arcane Lantern'].cooldownMs;
const ARCANE_LANTERN_DURATION_MS = SKILLS_DATA['Arcane Lantern'].durationMs;
let _arcaneLanternCooldownEnd = 0;
let _arcaneLanternExpireTimer = null;

function _useArcaneLantern(member, memberIndex) {
  const now = performance.now();
  if (now < _arcaneLanternCooldownEnd) {
    const remaining = Math.ceil((_arcaneLanternCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#a0d8ff">Arcane Lantern</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const arcaneLanternDurationMs = ARCANE_LANTERN_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.arcaneLight.active = true;
  skillsState.arcaneLight.expiresAt = now + arcaneLanternDurationMs;
  _arcaneLanternCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Arcane Lantern`] = now;

  playSkillSound('magic');
  triggerArcaneLanternEffect();
  showMessage(
    `<span style="color:#a0d8ff">✦ Arcane Lantern</span> — ${member.name} conjures magical light for 60s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Arcane Lantern' });

  if (_arcaneLanternExpireTimer) clearTimeout(_arcaneLanternExpireTimer);
  _arcaneLanternExpireTimer = setTimeout(() => {
    skillsState.arcaneLight.active = false;
    showMessage(`<span style="color:#a0d8ff">Arcane Lantern</span> fades — darkness returns.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Arcane Lantern' });
    _arcaneLanternExpireTimer = null;
  }, arcaneLanternDurationMs);

  _startSkillCooldownUI(memberIndex, _arcaneLanternCooldownEnd);
}

// ── Miner's Light (Thorek) ────────────────────────────────────────────────
let _minersLightCooldownEnd = 0;
let _minersLightExpireTimer = null;

function _useMinersLight(member, memberIndex) {
  const now = performance.now();
  if (now < _minersLightCooldownEnd) {
    const remaining = Math.ceil((_minersLightCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#d8d8ff">Miners Light</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const minersLightDurationMs = ARCANE_LANTERN_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  // Same duration and effect as Arcane Lantern
  skillsState.arcaneLight.active = true;
  skillsState.arcaneLight.expiresAt = now + minersLightDurationMs;
  _minersLightCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Miners Light`] = now;

  playSkillSound('miners-light');
  triggerArcaneLanternEffect();
  showMessage(
    `<span style="color:#d8d8ff">✦ Miners Light</span> — ${member.name} ignites a lantern for 60s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: "Miners Light" });

  if (_minersLightExpireTimer) clearTimeout(_minersLightExpireTimer);
  _minersLightExpireTimer = setTimeout(() => {
    // Both skills share the same global light state
    skillsState.arcaneLight.active = false;
    showMessage(`<span style="color:#d8d8ff">Miners Light</span> fades — darkness returns.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Miners Light' });
    _minersLightExpireTimer = null;
  }, minersLightDurationMs);

  _startSkillCooldownUI(memberIndex, _minersLightCooldownEnd);
}

// ── War Dance (Lumni) ───────────────────────────────────────────────────────
const WAR_DANCE_COOLDOWN_MS = SKILLS_DATA['War Dance']?.cooldownMs ?? 60000;
const WAR_DANCE_DURATION_MS = SKILLS_DATA['War Dance']?.durationMs ?? 30000;
let _warDanceCooldownEnd = 0;
let _warDanceExpireTimer = null;

function _useWarDance(member, memberIndex) {
  const now = performance.now();
  if (now < _warDanceCooldownEnd) {
    const remaining = Math.ceil((_warDanceCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#ff80c0">War Dance</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const warDanceDurationMs = WAR_DANCE_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.warDance.active = true;
  skillsState.warDance.expiresAt = now + warDanceDurationMs;
  _warDanceCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-War Dance`] = now;

  playSkillSound('war-dance');
  triggerWarDanceEffect();
  showMessage(
    `<span style="color:#ff80c0">✦ War Dance</span> — ${member.name} inspires the party! No stamina cost to attack for 30s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'War Dance' });

  if (_warDanceExpireTimer) clearTimeout(_warDanceExpireTimer);
  _warDanceExpireTimer = setTimeout(() => {
    skillsState.warDance.active = false;
    showMessage(`<span style="color:#ff80c0">War Dance</span> fades — the rhythm ends.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'War Dance' });
    _warDanceExpireTimer = null;
  }, warDanceDurationMs);

  _startSkillCooldownUI(memberIndex, _warDanceCooldownEnd);
}

// ── Whirlwind (Lumni) ─────────────────────────────────────────────────────
const WHIRLWIND_COOLDOWN_MS = SKILLS_DATA['Whirlwind'].cooldownMs;
const WHIRLWIND_DURATION_MS = SKILLS_DATA['Whirlwind'].durationMs;
let _whirlwindCooldownEnds = [0, 0, 0, 0];
let _whirlwindExpireTimers = [null, null, null, null];

function _useWhirlwind(member, memberIndex) {
  const now = performance.now();
  if (now < _whirlwindCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_whirlwindCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#a0f0ff">Whirlwind</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const whirlwindDurationMs = WHIRLWIND_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.whirlwind.active = true;
  skillsState.whirlwind.actorName = member.name;
  skillsState.whirlwind.expiresAt = now + whirlwindDurationMs;
  skillsState.whirlwind.magnitude = resolveSkillMagnitude('Whirlwind', SKILLS_DATA['Whirlwind'], member);
  _whirlwindCooldownEnds[memberIndex] = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Whirlwind`] = now;

  playSkillSound('whirlwind');
  triggerWhirlwindEffect();
  const whirlwindDelayStr = skillsState.whirlwind.magnitude.toFixed(2);
  showMessage(
    `<span style="color:#a0f0ff">✦ Whirlwind</span> — ${member.name} becomes a blur! Attack delay ×${whirlwindDelayStr} for 60s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Whirlwind' });

  if (_whirlwindExpireTimers[memberIndex]) clearTimeout(_whirlwindExpireTimers[memberIndex]);
  _whirlwindExpireTimers[memberIndex] = setTimeout(() => {
    skillsState.whirlwind.active = false;
    skillsState.whirlwind.actorName = null;
    showMessage(`<span style="color:#a0f0ff">Whirlwind</span> fades — movement returns to normal.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Whirlwind' });
    _whirlwindExpireTimers[memberIndex] = null;
  }, whirlwindDurationMs);

  _startSkillCooldownUI(memberIndex, _whirlwindCooldownEnds[memberIndex]);
}

// ── True Shot (Baldur) ──────────────────────────────────────────────────
const TRUE_SHOT_COOLDOWN_MS = SKILLS_DATA['True Shot'].cooldownMs;
const TRUE_SHOT_DURATION_MS = SKILLS_DATA['True Shot'].durationMs;
let _trueShotCooldownEnds = [0, 0, 0, 0];
let _trueShotExpireTimers = [null, null, null, null];

// ── Double Attack ──────────────────────────────────────────────────────────
const DOUBLE_ATTACK_DURATION_MS = SKILLS_DATA['Double Attack']?.durationMs ?? 20000;
let _doubleAttackCooldownEnds = [0, 0, 0, 0];
let _doubleAttackExpireTimers = [null, null, null, null];

function _useDoubleAttack(member, memberIndex) {
  const now = performance.now();
  if (now < _doubleAttackCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_doubleAttackCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#ff8080">Double Attack</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const skillDef = SKILLS_DATA['Double Attack'];
  const mag = resolveSkillMagnitude('Double Attack', skillDef, member);
  const cooldownMs = (skillDef?.cooldownMs ?? 90000);
  
  // Base duration is 20s. Any magnitude > 1 (e.g. from the dagger's +20 bonus)
  // adds directly to the duration in seconds. Also apply any item duration bonus.
  const durationMs = (skillDef?.durationMs ?? 20000) + (mag > 1 ? (mag - 1) * 1000 : 0) + (member.skillDurationBonusMs ?? 0);

  skillsState.doubleAttack.active = true;
  skillsState.doubleAttack.actorName = member.name;
  skillsState.doubleAttack.expiresAt = now + durationMs;

  _doubleAttackCooldownEnds[memberIndex] = now + cooldownMs;
  lastAttackTimes[`${memberIndex}-skill-Double Attack`] = now;

  playSkillSound('double-attack');
  triggerDoubleAttackEffect();

  showMessage(
    `<span style="color:#ff8080">✦ Double Attack</span> — ${member.name} enters a state of focused aggression! Striking twice with every attack for 20s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Double Attack' });

  if (_doubleAttackExpireTimers[memberIndex]) clearTimeout(_doubleAttackExpireTimers[memberIndex]);
  _doubleAttackExpireTimers[memberIndex] = setTimeout(() => {
    // Only deactivate if this member was the one who activated the current state
    // (In case of multiple Double Attackers, though unlikely for now)
    if (skillsState.doubleAttack.actorName === member.name) {
      skillsState.doubleAttack.active = false;
      skillsState.doubleAttack.actorName = null;
      showMessage(`<span style="color:#ff8080">Double Attack</span> fades — focus returns to normal.`, 2500);
      addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Double Attack' });
    }
    _doubleAttackExpireTimers[memberIndex] = null;
  }, durationMs);

  _startSkillCooldownUI(memberIndex, _doubleAttackCooldownEnds[memberIndex]);
}

function _useTrueShot(member, memberIndex) {
  const now = performance.now();
  if (now < _trueShotCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_trueShotCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#ffe080">True Shot</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 60) * 1000;
  const trueShotDurationMs = TRUE_SHOT_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.trueShot.active = true;
  skillsState.trueShot.actorName = member.name;
  skillsState.trueShot.expiresAt = now + trueShotDurationMs;
  _trueShotCooldownEnds[memberIndex] = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-True Shot`] = now;

  playSkillSound('magic');
  triggerTrueShotEffect();
  showMessage(
    `<span style="color:#ffe080">✦ True Shot</span> — ${member.name} focuses! Ranged attacks will not miss for 20s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'True Shot' });

  if (_trueShotExpireTimers[memberIndex]) clearTimeout(_trueShotExpireTimers[memberIndex]);
  _trueShotExpireTimers[memberIndex] = setTimeout(() => {
    skillsState.trueShot.active = false;
    skillsState.trueShot.actorName = null;
    showMessage(`<span style="color:#ffe080">True Shot</span> fades — focus returns to normal.`, 2500);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'True Shot' });
    _trueShotExpireTimers[memberIndex] = null;
  }, trueShotDurationMs);

  _startSkillCooldownUI(memberIndex, _trueShotCooldownEnds[memberIndex]);
}

// ── Rampart ──────────────────────────────────────────────────────────────
const RAMPART_DURATION_MS = SKILLS_DATA['Rampart']?.durationMs ?? 60000;
let _rampartCooldownEnds = [0, 0, 0, 0];
let _rampartExpireTimers = [null, null, null, null];

function _useRampart(member, memberIndex) {
  const now = performance.now();
  if (now < _rampartCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_rampartCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#ffd700">Rampart</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const skillDef = SKILLS_DATA['Rampart'];
  const mag = resolveSkillMagnitude('Rampart', skillDef, member);
  const cooldownMs = (skillDef.cooldownMs ?? 120000);

  const rampartDurationMs = RAMPART_DURATION_MS + (member.skillDurationBonusMs ?? 0);
  skillsState.rampart.active = true;
  skillsState.rampart.actorName = member.name;
  skillsState.rampart.expiresAt = now + rampartDurationMs;
  skillsState.rampart.magnitude = mag;

  _rampartCooldownEnds[memberIndex] = now + cooldownMs;
  lastAttackTimes[`${memberIndex}-skill-Rampart`] = now;

  playSkillSound('rampart');
  triggerRampartEffect();
  showMessage(
    `<span style="color:#ffd700">✦ Rampart</span> — ${member.name} braces themselves! Defence rating doubled for 60s.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Rampart' });

  if (_rampartExpireTimers[memberIndex]) clearTimeout(_rampartExpireTimers[memberIndex]);
  _rampartExpireTimers[memberIndex] = setTimeout(() => {
    if (skillsState.rampart.actorName === member.name) {
      skillsState.rampart.active = false;
      skillsState.rampart.actorName = null;
      showMessage(`<span style="color:#ffd700">Rampart</span> fades — the character lowers their guard.`, 2500);
      addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Rampart' });
    }
    _rampartExpireTimers[memberIndex] = null;
  }, rampartDurationMs);

  _startSkillCooldownUI(memberIndex, _rampartCooldownEnds[memberIndex]);
}

// ── Lay Trap (Elrond / Baldur) ────────────────────────────────────────────
const LAY_TRAP_COOLDOWN_MS = SKILLS_DATA['Lay Trap'].cooldownMs;
let _layTrapCooldownEnds = [0, 0, 0, 0];

function _useLayTrap(member, memberIndex) {
  const now = performance.now();
  if (now < _layTrapCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_layTrapCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#c07030">Lay Trap</span> — ready in ${remaining}s`, 2000);
    return;
  }

  const dir = facingDir();
  const frontRow = player.gridRow + dir.dz;
  const frontCol = player.gridCol + dir.dx;

  const element = member.trapConfig?.element ?? 'none';
  const trapType = member.trapConfig?.type ?? 'trap1';
  const delay = member.trapConfig?.delay ?? false;
  const { damageMult, freezeMult } = _getTrapProgressionMults(member.trapConfig?.progression ?? 0);
  const trapDamageBonus = member.skillBonuses?.['trapDamage'] ?? 0;
  const result = placeTrap(trapType, frontRow, frontCol, 0, { element, damageMult, freezeMult, delay, trapDamageBonus });
  if (result !== true) {
    const reason = result === 'blocked' ? 'the way is blocked'
      : result === 'already-trap' ? 'a trap is already there'
      : result === 'scarred' ? 'the floor is too damaged to set a trap'
      : 'the trap cannot be placed there';
    showMessage(`<span style="color:#c07030">Lay Trap</span> — ${reason}.`, 2500);
    return;
  }

  _layTrapCooldownEnds[memberIndex] = now + LAY_TRAP_COOLDOWN_MS;
  lastAttackTimes[`${memberIndex}-skill-Lay Trap`] = now;

  playSoundByUrl('/sounds/actions/skills/set-trap.mp3', 0.8);
  showMessage(
    `<span style="color:#c07030">✦ Lay Trap</span> — ${member.name} sets a trap on the floor ahead.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Lay Trap' });

  _startSkillCooldownUI(memberIndex, _layTrapCooldownEnds[memberIndex]);
  // Refresh so whichever skill slot holds Lay Trap (slot 1-6) picks up the
  // cooldown styling via lastAttackTimes, not just the primary slot that
  // _startSkillCooldownUI touches directly.
  refreshPartyCards();
}

// ── Runic Scholar (Ashar) ────────────────────────────────────────────────
const RUNIC_SCHOLAR_COOLDOWN_MS = SKILLS_DATA['Runic Scholar'].cooldownMs;
let _runicScholarCooldownEnds = [0, 0, 0, 0];

function _useRunicScholar(member, memberIndex) {
  const now = performance.now();

  // Toggle off if already primed (lets the player cancel — cooldown still applies)
  if (member.runicScholarActive) {
    member.runicScholarActive = false;
    refreshPartyCards();
    showMessage(`<span style="color:#c080ff">Runic Scholar</span> — ${member.name} releases the charge.`, 2000);
    addLogEntry({ type: 'skill', subtype: 'expire', actor: member.name, skillName: 'Runic Scholar' });
    return;
  }

  if (now < _runicScholarCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_runicScholarCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#c080ff">Runic Scholar</span> — ready in ${remaining}s`, 2000);
    return;
  }

  member.runicScholarActive = true;
  member.runicScholarMagnitude = resolveSkillMagnitude('Runic Scholar', SKILLS_DATA['Runic Scholar'], member);
  _runicScholarCooldownEnds[memberIndex] = now + RUNIC_SCHOLAR_COOLDOWN_MS;
  lastAttackTimes[`${memberIndex}-skill-Runic Scholar`] = now;
  refreshPartyCards(); // immediately lights up the skill slot glow

  playSkillSound('magic');
  triggerRunicScholarEffect();
  showMessage(
    `<span style="color:#c080ff">✦ Runic Scholar</span> — ${member.name} channels the runes! Next spell deals ×${member.runicScholarMagnitude.toFixed(1)} damage.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Runic Scholar' });

  _startSkillCooldownUI(memberIndex, _runicScholarCooldownEnds[memberIndex]);
}

// ── Mana Tap (Ashar) ─────────────────────────────────────────────────────
const MANA_TAP_COOLDOWN_MS = SKILLS_DATA['Mana Tap'].cooldownMs;
let _manaTapCooldownEnd = 0;

function _useManaTap(member, memberIndex) {
  const now = performance.now();
  if (now < _manaTapCooldownEnd) {
    const remaining = Math.ceil((_manaTapCooldownEnd - now) / 1000);
    showMessage(`<span style="color:#40c0ff">Mana Tap</span> — ready in ${remaining}s`, 2000);
    return;
  }

  if (member.mp >= member.mpMax) {
    showMessage(`<span style="color:#40c0ff">Mana Tap</span> — ${member.name}'s mana is already full.`, 2000);
    return;
  }

  const def = getItemDef(member.equipment.skill.name);
  const delayMs = (def?.delay ?? 120) * 1000;
  _manaTapCooldownEnd = now + delayMs;
  lastAttackTimes[`${memberIndex}-skill-Mana Tap`] = now;
  setMp(member.id, member.mpMax);

  playSkillSound('magic');
  triggerManaTapEffect();
  showMessage(
    `<span style="color:#40c0ff">✦ Mana Tap</span> — ${member.name} draws on hidden reserves! Mana fully restored.`,
    3000
  );
  addLogEntry({ type: 'skill', actor: member.name, skillName: 'Mana Tap' });
  _startSkillCooldownUI(memberIndex, _manaTapCooldownEnd);
}

// ── Heal (Korg / Skills) ──────────────────────────────────────────────────
const HEAL_SKILL_COOLDOWN_MS = 45000;
let _healSkillCooldownEnds = [0, 0, 0, 0]; // per-member cooldown for Heal skill if shared

function _useHealSkill(member, memberIndex) {
  const now = performance.now();
  if (now < _healSkillCooldownEnds[memberIndex]) {
    const remaining = Math.ceil((_healSkillCooldownEnds[memberIndex] - now) / 1000);
    showMessage(`<span style="color:#ff80c0">Heal</span> — ready in ${remaining}s`, 2000);
    return;
  }

  // Skills that require a target picker
  // We don't deduct MP/cooldown here; we do it in _executePartyMemberSpell
  // but for skills we need to manually handle the "hand" as 'skill'
  _enterPartyTargetMode(member, memberIndex, 'skill', {
    name: 'Heal',
    attackType: ACTIONS.HEAL,
    mpCost: 12,
    cooldown: HEAL_SKILL_COOLDOWN_MS,
    icon: '/icons/spells/heal.webp',
  });
}

/**
 * Special override for skills that used the target picker.
 * Normally _executePartyMemberSpell handles spells.
 * We need to ensure it also sets our custom skill cooldown if it was a 'skill' use.
 */
// I will need to update _executePartyMemberSpell to handle the cooldown if it came from a skill slot.

// ── Skill slot cooldown visual ────────────────────────────────────────────
/**
 * Marks the skill slot as cooling down until expiresAt, then clears it.
 * @param {number} memberIndex - Party slot index (0-3)
 * @param {number} expiresAt   - performance.now() timestamp when cooldown ends
 */
function _startSkillCooldownUI(memberIndex, expiresAt, slotKey = 'skill') {
  const suffix = slotKey === 'skill' ? '' : slotKey.replace('skill', '');
  const slotEl = document.getElementById(`slot-sk${suffix}-${memberIndex}`);
  if (!slotEl) return;

  if (slotEl._cdTimer) clearInterval(slotEl._cdTimer);

  // Remove any stale badge from a previous system
  slotEl.querySelector('.skill-cd-badge')?.remove();

  slotEl.classList.add('slot-cooling-down');

  // Visual drain sweep (same element refreshMember maintains)
  const _totalMs = expiresAt - performance.now();
  if (_totalMs > 0) {
    let sweep = slotEl.querySelector('.slot-cd-sweep');
    if (!sweep) { sweep = document.createElement('span'); sweep.className = 'slot-cd-sweep'; slotEl.appendChild(sweep); }
    sweep.style.animation = 'none';
    sweep.style.setProperty('--cd-start', '100%');
    sweep.style.setProperty('--cd-dur', `ms`);
    void sweep.offsetWidth;
    sweep.style.animation = '';
  }

  function tick() {
    if (performance.now() >= expiresAt) {
      clearInterval(slotEl._cdTimer);
      slotEl._cdTimer = null;
      slotEl.classList.remove('slot-cooling-down');
      slotEl.querySelector('.slot-cd-sweep')?.remove();
    }
  }

  tick();
  slotEl._cdTimer = setInterval(tick, 500);
}

// ─────────────────────────────────────────────
//  DOM WIRING
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
//  INVENTORY SORT
// ─────────────────────────────────────────────
export function _getItemSortPriority(item) {
  const def = getItemDef(item.name);
  if (!def) return 99;
  const slot = def.slot;
  const type = def.type;
  if (slot === 'bothHands' || slot === 'hand') return 0;        // weapons
  if (slot === 'head' || slot === 'body' || slot === 'legs' || slot === 'feet') return 1; // armour
  if (slot === 'neck' || slot === 'ring' || slot === 'ammo') return 2;  // accessories
  if (slot === 'skill') return 3;                                // skills
  if (type === 'spellbook') return 4;                           // spellbooks
  if (type === 'potion') return 5;                              // potions
  if (slot === 'loot') return 6;                                // loot
  return 7;
}

/**
 * Consolidate any stackable items in this member's inventory into the fewest
 * possible slots (up to each item's stackCount maximum).
 */
function _stackInventoryFor(m) {
  if (!m?.inventory) return;
  const stackTotals = new Map();
  const stackOrder = new Map();
  const singles = [];
  for (let i = 0; i < m.inventory.length; i++) {
    const it = m.inventory[i];
    if (!it) continue;
    // HQ items never stack — treat them as singles even if the base item is stackable
    if (isStackable(it.name) && !it.hq) {
      if (!stackOrder.has(it.name)) stackOrder.set(it.name, i);
      stackTotals.set(it.name, (stackTotals.get(it.name) ?? 0) + itemCount(it));
    } else {
      singles.push({ item: it, order: i });
    }
  }
  for (let i = 0; i < m.inventory.length; i++) m.inventory[i] = null;

  const entries = [];
  for (const [name, total] of stackTotals) {
    entries.push({ kind: 'stack', name, total, order: stackOrder.get(name) });
  }
  for (const s of singles) entries.push({ kind: 'single', item: s.item, order: s.order });
  entries.sort((a, b) => a.order - b.order);

  let slot = 0;
  for (const e of entries) {
    if (slot >= m.inventory.length) break;
    if (e.kind === 'stack') {
      const def = getItemDef(e.name);
      const stackMax = getStackMax(def);
      let remaining = e.total;
      while (remaining > 0 && slot < m.inventory.length) {
        const add = Math.min(stackMax, remaining);
        m.inventory[slot++] = { name: e.name, slot: def.slot, count: add };
        remaining -= add;
      }
    } else {
      m.inventory[slot++] = e.item;
    }
  }
}

function _sortInventory() {
  if (activeCharIndex === null) return;
  playInventorySortSound();
  const m = party[activeCharIndex];
  _stackInventoryFor(m);
  renderModal(activeCharIndex);
}

/**
 * Take 1 unit out of a stack and place it in the first free inventory slot.
 * Refuses if count <= 1 or inventory has no free slot.
 */
function _splitStack(memberIndex, invIndex) {
  const m = party[memberIndex];
  const item = m?.inventory?.[invIndex];
  if (!item) return false;
  if (itemCount(item) <= 1) return false;
  const free = m.inventory.indexOf(null);
  if (free === -1) {
    showMessage('Inventory full — cannot unstack.');
    return false;
  }
  const def = getItemDef(item.name);
  item.count = itemCount(item) - 1;
  m.inventory[free] = { name: item.name, slot: def?.slot ?? item.slot, count: 1 };
  playItemSound(item.name, def?.slot ?? item.slot);
  renderModal(memberIndex);
  refreshPartyCards();
  return true;
}

function buildInventoryGrid() {
  const grid = document.getElementById('inventory-grid');
  grid.innerHTML = '';
  for (let i = 0; i < INVENTORY_SIZE; i++) {
    const cell = document.createElement('div');
    cell.className = 'inv-cell';
    cell.dataset.index = i;
    cell.addEventListener('click', onInventoryCellClick);
    cell.addEventListener('contextmenu', onInventoryCellContextMenu);
    // Hover tooltip — reads live item each time in case it changed; compares against equipped gear
    attachTooltipListeners(
      cell,
      () => {
        if (activeCharIndex === null) return null;
        return party[activeCharIndex].inventory[i] ?? null;
      },
      false,
      false,
      0,
      () => (activeCharIndex !== null ? party[activeCharIndex] : null)
    );
    grid.appendChild(cell);
  }
}

function attachPaperdollListeners() {
  SLOT_KEYS.forEach((key) => {
    const el = document.getElementById(`pd-${key}`);
    if (!el) return;
    el.addEventListener('click', onPaperdollSlotClick);
    el.addEventListener('contextmenu', onPaperdollSlotContextMenu);
    // Hover tooltip for equipped items
    attachTooltipListeners(el, () => {
      if (activeCharIndex === null) return null;
      const m = party[activeCharIndex];
      let item = m.equipment[key] ?? null;
      
      if (item && key.startsWith('skill')) {
        const skillDef = SKILLS_DATA[item.name];
        if (skillDef) {
          const potency = _formatSkillPotency(item.name, m);
          return { ...skillDef, name: item.name, isSkill: true, potency };
        }
      }
      
      return item;
    });
  });

}


function attachBarTooltipListeners() {
  const hpRow = document.getElementById('equip-row-hp');
  if (hpRow) {
    attachTooltipListeners(hpRow, () => ({
      name: 'Health',
      description: 'Represents your physical well-being. If this reaches zero, the character is knocked out and can no longer fight.',
      isCustom: true
    }));
  }
  const mpRow = document.getElementById('equip-row-mp');
  if (mpRow) {
    attachTooltipListeners(mpRow, () => ({
      name: 'Mana',
      description: 'The magical energy needed to cast spells and channel divine power.',
      isCustom: true
    }));
  }
  const spRow = document.getElementById('equip-row-sp');
  if (spRow) {
    attachTooltipListeners(spRow, () => ({
      name: 'Stamina',
      description: 'Physical endurance used for sprinting, heavy lifting, and advanced combat techniques.',
      isCustom: true
    }));
  }
}

function attachCardListeners() {
  party.forEach((m, i) => {
    const card = document.getElementById(`member-${i}`);
    if (!card) return;

    // Clicking the portrait opens the equipment modal
    const portrait = card.querySelector('.portrait');
    if (portrait) {
      portrait.addEventListener('click', (e) => {
        e.stopPropagation();
        openModal(i);
      });
      // Right-click the portrait → stance selector (only for members with stances).
      portrait.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const m = party[i];
        if (!m || m.isEmpty || m.isDead) return;
        if (!getAvailableStances(m).length) return;
        showStanceMenu(e.clientX, e.clientY, i);
      });
    }

    // Clicking the left/right hand slots uses the item — does NOT open modal
    const lhSlot = document.getElementById(`slot-lh-${i}`);
    const rhSlot = document.getElementById(`slot-rh-${i}`);

    if (lhSlot) {
      lhSlot.addEventListener('click', (e) => {
        e.stopPropagation(); // prevent card click / modal open
        useHand(i, 'left');
      });
      lhSlot.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const m = party[i];
        if (!m || m.isEmpty) return;
        // Weapon skill: right-click an item that defines one to activate it.
        const lhItem = m.equipment?.leftHand;
        if (lhItem) {
          try { if (getItemDef(lhItem.name)?.weaponSkill) { useWeaponSkill(i, 'left'); return; } } catch (err) { /* ignore */ }
        }
        if (m.equipment?.leftHand?.slot === 'spell' && m.spells?.length) {
          _showSkillSwitchMenu(e.clientX, e.clientY, i, 'spell', 'leftHand');
        }
      });
    }
    if (rhSlot) {
      rhSlot.addEventListener('click', (e) => {
        e.stopPropagation();
        useHand(i, 'right');
      });
      rhSlot.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const m = party[i];
        if (!m || m.isEmpty) return;
        // bothHands weapons mirror to the left slot — drive the skill off whichever
        // hand actually holds a weaponSkill item.
        const lh = m.equipment?.leftHand;
        const lhBoth = lh ? (() => { try { return getItemDef(lh.name)?.slot === 'bothHands'; } catch { return false; } })() : false;
        const rhItem = lhBoth ? lh : m.equipment?.rightHand;
        if (rhItem) {
          try { if (getItemDef(rhItem.name)?.weaponSkill) { useWeaponSkill(i, lhBoth ? 'left' : 'right'); return; } } catch (err) { /* ignore */ }
        }
        if (m.equipment?.rightHand?.slot === 'spell' && m.spells?.length) {
          _showSkillSwitchMenu(e.clientX, e.clientY, i, 'spell', 'rightHand');
        }
      });
    }

    ['skill', 'skill2', 'skill3', 'skill4', 'skill5', 'skill6'].forEach(slotKey => {
      const suffix = slotKey === 'skill' ? '' : slotKey.replace('skill', '');
      const slotEl = document.getElementById(`slot-sk${suffix}-${i}`);
      if (!slotEl) return;
      slotEl.addEventListener('click', (e) => {
        e.stopPropagation();
        useSkillSlot(i, slotKey);
      });
      slotEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const m = party[i];
        if (!m || m.isEmpty) return;
        _showActionSlotContextMenu(e.clientX, e.clientY, i, slotKey);
      });
    });

  });
}

function attachOverlayListeners() {
  // Ammo rotate button — same swap as keys 1-4 in game
  const ammoRotateBtn = document.getElementById('ammo-rotate-btn');
  if (ammoRotateBtn) {
    ammoRotateBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeCharIndex === null) return;
      if (party[activeCharIndex]?.isDead) return;
      if (rotateAmmo(activeCharIndex)) renderModal(activeCharIndex);
    });
  }

  // Ammo B slot — clicking returns the alternate ammo to inventory
  const ammoBSlot = document.getElementById('pd-ammoB');
  if (ammoBSlot) {
    ammoBSlot.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeCharIndex === null) return;
      const m = party[activeCharIndex];
      if (!m || m.isDead) return;
      const item = m.ammoB;
      if (!item) return;
      const slot = m.inventory.indexOf(null);
      if (slot === -1) {
        showMessage('Inventory full!');
        return;
      }
      m.inventory[slot] = item;
      m.ammoB = null;
      renderModal(activeCharIndex);
      refreshPartyCards();
    });
    attachTooltipListeners(ammoBSlot, () => {
      if (activeCharIndex === null) return null;
      return party[activeCharIndex].ammoB ?? null;
    });
  }

  // Action slot picker close button + backdrop click
  const aspClose = document.getElementById('action-slot-picker-close');
  if (aspClose) aspClose.addEventListener('click', closeActionSlotPicker);
  const aspOverlay = document.getElementById('action-slot-picker-overlay');
  if (aspOverlay) aspOverlay.addEventListener('click', (e) => {
    if (e.target === aspOverlay) closeActionSlotPicker();
  });

  // Portrait tab delegation — persists across updatePartyBar re-renders
  document.getElementById('equip-party-bar')
    .addEventListener('click', (e) => {
      const btn = e.target.closest('.equip-party-member');
      if (!btn || btn.classList.contains('empty')) return;
      const idx = parseInt(btn.dataset.memberIndex, 10);
      if (!isNaN(idx)) openModal(idx);
    });

  // Close button
  document.getElementById('equip-close')
    .addEventListener('click', closeModal);

  // Click on dark backdrop (not the modal box itself)
  document.getElementById('equip-overlay')
    .addEventListener('click', (e) => {
      if (e.target === document.getElementById('equip-overlay')) closeModal();
    });

  // Escape key — close context menu first, then modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (_pickerCtx !== null) {
        e.stopPropagation();
        closeActionSlotPicker();
        return;
      }
      if (_skillSwMenuCtx !== null) {
        e.stopPropagation();
        _hideSkillSwitchMenu();
        return;
      }
      if (_ctxInvIndex !== null) {
        e.stopPropagation();
        _hideContextMenu();
        return;
      }
      if (activeCharIndex !== null) {
        e.stopPropagation();
        closeModal();
      }
      if (activeCharDevIndex !== null) {
        e.stopPropagation();
        closeCharDevModal();
      }
    }

    // I key — open character inventory
    if (e.key === 'i' || e.key === 'I') {
      if (activeCharIndex !== null || activeCharDevIndex !== null) return; // already open
      const overlayOpen = ['tactics-overlay', 'chest-overlay', 'armor-stand-overlay', 'merchant-overlay', 'main-menu-overlay'].some(id => {
        const el = document.getElementById(id);
        return el && window.getComputedStyle(el).display !== 'none';
      });
      if (overlayOpen) return;
      const firstIndex = party.findIndex(m => !m.isEmpty && !m.isDead);
      if (firstIndex !== -1) openModal(firstIndex);
    }

    // C key — open inventory on skill tree tab
    if (e.key === 'c' || e.key === 'C') {
      if (activeCharIndex !== null || activeCharDevIndex !== null) return;
      const overlayOpen = ['tactics-overlay', 'chest-overlay', 'armor-stand-overlay', 'merchant-overlay', 'main-menu-overlay'].some(id => {
        const el = document.getElementById(id);
        return el && window.getComputedStyle(el).display !== 'none';
      });
      if (overlayOpen) return;
      const firstIndex = party.findIndex(m => !m.isEmpty && !m.isDead);
      if (firstIndex !== -1) openModal(firstIndex, 'skilltree');
    }
  });

  // Click outside context menus → dismiss them
  document.addEventListener('mousedown', (e) => {
    const skillMenu = document.getElementById('skill-switch-menu');
    if (!skillMenu.classList.contains('skill-sw-hidden') && !skillMenu.contains(e.target)) {
      _hideSkillSwitchMenu();
    }
    const invMenu = document.getElementById('inv-context-menu');
    if (!invMenu.classList.contains('inv-ctx-hidden') && !invMenu.contains(e.target)) {
      _hideContextMenu();
    }
  });
}




/**
 * Public helper to add `qty` of `itemName` to a specific character's inventory.
 * For stackable items, merges into existing stacks (respecting stackCount max)
 * before opening new slots. Returns true if ALL units were placed, false otherwise.
 *
 * opts.hq: when true, each added item is an HQ variant. HQ items never stack
 * (neither with regular nor with other HQ) — one cell each.
 */
export function addItemToInventory(charIndex, itemName, qty = 1, opts = {}) {
  const m = party[charIndex];
  if (!m || m.isEmpty) return false;

  const def = getItemDef(itemName);
  if (!def) return false;

  const stackMax = getStackMax(def);
  const isHQ = !!opts.hq;
  let remaining = qty;

  // Merge into existing stacks only for non-HQ adds, and never merge into HQ cells.
  if (!isHQ && stackMax > 1) {
    for (let i = 0; i < m.inventory.length && remaining > 0; i++) {
      const it = m.inventory[i];
      if (!it || it.name !== itemName || it.hq) continue;
      const have = itemCount(it);
      const space = stackMax - have;
      if (space <= 0) continue;
      const add = Math.min(space, remaining);
      it.count = have + add;
      remaining -= add;
    }
  }

  while (remaining > 0) {
    const freeIndex = m.inventory.indexOf(null);
    if (freeIndex === -1) return false;
    if (isHQ) {
      const slotEntry = { name: itemName, slot: def.slot, hq: true };
      m.inventory[freeIndex] = slotEntry;
      remaining -= 1;
    } else {
      const add = Math.min(stackMax, remaining);
      const slotEntry = { name: itemName, slot: def.slot };
      if (stackMax > 1) slotEntry.count = add;
      m.inventory[freeIndex] = slotEntry;
      remaining -= add;
    }
  }

  return true;
}

/** Returns number of free inventory slots (null slots only, not stacks with headroom). */
export function inventoryFreeSlots(m) {
  return (m?.inventory || []).filter(it => it === null).length;
}

// ─────────────────────────────────────────────
//  PUBLIC INIT
// ─────────────────────────────────────────────
export function initEquipment() {
  extendPartyData();
  buildInventoryGrid();
  attachPaperdollListeners();
  attachBarTooltipListeners();
  attachCardListeners();
  attachOverlayListeners();
  attachCharDevListeners();

  // Sort button
  const sortBtn = document.getElementById('inv-sort-btn');
  if (sortBtn) sortBtn.addEventListener('click', _sortInventory);

  // Drop confirmation buttons
  const dropYes = document.getElementById('drop-confirm-yes');
  const dropNo = document.getElementById('drop-confirm-no');
  if (dropYes) dropYes.addEventListener('click', _confirmDrop);
  if (dropNo) dropNo.addEventListener('click', _hideDropConfirm);
}

function attachCharDevListeners() {
  // Char Dev Close
  const closeBtn = document.getElementById('char-dev-close');
  if (closeBtn) closeBtn.addEventListener('click', closeCharDevModal);

  // Char Dev Prev / Next — cycle through non-empty party members
  function navigateCharDev(direction) {
    if (activeCharDevIndex === null) return;
    const total = party.length;
    let idx = activeCharDevIndex;
    for (let i = 0; i < total - 1; i++) {
      idx = (idx + direction + total) % total;
      if (!party[idx].isEmpty) {
        openCharDevModal(idx);
        return;
      }
    }
  }

  const prevBtn = document.getElementById('char-dev-prev');
  const nextBtn = document.getElementById('char-dev-next');
  if (prevBtn) prevBtn.addEventListener('click', () => navigateCharDev(-1));
  if (nextBtn) nextBtn.addEventListener('click', () => navigateCharDev(1));

  // Confirm Level Up — apply chosen tree node
  const confirmBtn = document.getElementById('char-dev-confirm');
  if (confirmBtn) {
    confirmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const charIdx = activeCharIndex ?? activeCharDevIndex;
      if (charIdx === null) return;
      const m = party[charIdx];
      if (!m || m.isEmpty || (m.pendingNodePicks ?? 0) <= 0) return;
      if (!m.pendingNodeChoice) return;

      const tree = getSkillTree(m.skillTreeId);
      if (!tree) return;
      const node = tree.nodes.find(n => n.id === m.pendingNodeChoice);
      if (!node) return;

      applyNodeBenefit(m, node);
      if (!m.acquiredNodes) m.acquiredNodes = ['start'];
      m.acquiredNodes.push(m.pendingNodeChoice);
      m.pendingNodePicks = (m.pendingNodePicks ?? 1) - 1;
      m.pendingNodeChoice = null;

      updateEffectiveStats(m);

      if ((m.pendingNodePicks ?? 0) > 0) {
        _renderSkillTreeTab(m, charIdx);
        renderModal(charIdx);
        refreshPartyCards();
      } else {
        m.pendingLevelUp = false;
        playLevelUpConfirmSound();

        const messages = [
          `${m.name} has grown in power!`,
          `${m.name} feels a surge of new energy!`,
          `${m.name} has mastered new techniques!`,
          `${m.name} becomes even more formidable!`,
          `${m.name} ascends to new heights!`
        ];
        showMessage(messages[Math.floor(Math.random() * messages.length)]);
        closeCharDevModal();
      }
    });
  }
}

// ─────────────────────────────────────────────
//  PARCHMENT READING
// ─────────────────────────────────────────────

function _readParchment(memberIndex, invIndex, def) {
  const overlay = document.getElementById('parchment-overlay');
  const body = document.getElementById('parchment-body');
  const title = document.getElementById('parchment-title');
  
  if (!overlay || !body) return;
  
  title.textContent = def.name || 'Parchment';
  body.innerHTML = '';
  
  if (def.parchmentType === 'minor-potions' || def.parchmentType === 'party-potions') {
    const isParty = def.parchmentType === 'party-potions';
    let html = `<p style="margin-bottom: 20px;"><em>The following recipes for alchemical ${isParty ? 'party ' : ''}concoctions have been inscribed:</em></p>`;

    POTIONS.forEach(p => {
      // Filter based on parchment type
      if (isParty && !p.partyPotion) return;
      if (!isParty && p.partyPotion) return;

      html += `<div style="margin-bottom: 15px;">`;
      html += `<strong style="font-size: 1.1em; color: #5a2a1a;">${p.name}</strong><br/>`;
      if (p.ingredients && p.ingredients.length > 0) {
        html += `<div style="margin: 5px 0;">`;
        p.ingredients.forEach(ing => {
          html += `• ${ing.quantity}x ${ing.name}<br/>`;
        });
        html += `</div>`;
      } else {
        html += `• Unknown ingredients<br/>`;
      }
      html += `</div>`;
    });
    body.innerHTML = html;
  } else if (def.parchmentType === 'potions') {
    let html = `<p style="margin-bottom: 20px;"><em>The following alchemical recipes have been inscribed:</em></p>`;
    POTIONS.forEach(p => {
      if (p.partyPotion) return;
      if (p.name.startsWith('Minor')) return;
      html += `<div style="margin-bottom: 15px;">`;
      html += `<strong style="font-size: 1.1em; color: #5a2a1a;">${p.name}</strong><br/>`;
      if (p.ingredients && p.ingredients.length > 0) {
        html += `<div style="margin: 5px 0;">`;
        p.ingredients.forEach(ing => {
          html += `• ${ing.quantity}x ${ing.name}<br/>`;
        });
        html += `</div>`;
      } else {
        html += `• Unknown ingredients<br/>`;
      }
      html += `</div>`;
    });
    body.innerHTML = html;
  } else if (def.parchmentType === 'forge-armour' || def.parchmentType === 'forge-weapons') {
    const isWeapons = def.parchmentType === 'forge-weapons';
    const weaponNames = new Set(WEAPONS.map(w => w.name));
    const label = isWeapons ? 'weapons' : 'armour';
    let html = `<p style="margin-bottom: 20px;"><em>The following secrets of forging magical ${label} have been inscribed:</em></p>`;
    FORGE.forEach(item => {
      const isWeapon = weaponNames.has(item.name);
      if (isWeapons && !isWeapon) return;
      if (!isWeapons && isWeapon) return;
      html += `<div style="margin-bottom: 15px;">`;
      html += `<strong style="font-size: 1.1em; color: #5a2a1a;">${item.name}</strong><br/>`;
      if (item.ingredients && item.ingredients.length > 0) {
        html += `<div style="margin: 5px 0;">`;
        item.ingredients.forEach(ing => {
          html += `• ${ing.quantity}x ${ing.name}<br/>`;
        });
        html += `</div>`;
      } else {
        html += `• Unknown ingredients<br/>`;
      }
      html += `</div>`;
    });
    body.innerHTML = html;
  } else if (def.parchmentType === 'essence-recipe' && def.recipeName) {
    const item = FORGE.find(r => r.name === def.recipeName);
    let html = `<p style="margin-bottom: 20px;"><em>The following ancient monster-crafted recipe has been deciphered:</em></p>`;
    if (item) {
      html += `<div style="margin-bottom: 15px;">`;
      html += `<strong style="font-size: 1.1em; color: #5a2a1a;">${item.name}</strong><br/>`;
      if (item.ingredients && item.ingredients.length > 0) {
        html += `<div style="margin: 5px 0;">`;
        item.ingredients.forEach(ing => {
          html += `• ${ing.quantity}x ${ing.name}<br/>`;
        });
        html += `</div>`;
      } else {
        html += `• Unknown ingredients<br/>`;
      }
      html += `</div>`;
    } else {
      html += `<p>${def.description || 'The parchment is blank.'}</p>`;
    }
    body.innerHTML = html;
  } else if ((def.parchmentType === 'essence-armour' || def.parchmentType === 'essence-weapons') && def.essenceName) {
    const isWeapons = def.parchmentType === 'essence-weapons';
    const weaponNames = new Set(WEAPONS.map(w => w.name));
    const label = isWeapons ? 'weapons' : 'armour';
    let html = `<p style="margin-bottom: 20px;"><em>The following ancient monster-crafted ${label} recipes have been deciphered:</em></p>`;
    FORGE
      .filter(item => item.ingredients.some(i => i.name === def.essenceName))
      .filter(item => isWeapons ? weaponNames.has(item.name) : !weaponNames.has(item.name))
      .forEach(item => {
        html += `<div style="margin-bottom: 15px;">`;
        html += `<strong style="font-size: 1.1em; color: #5a2a1a;">${item.name}</strong><br/>`;
        if (item.ingredients && item.ingredients.length > 0) {
          html += `<div style="margin: 5px 0;">`;
          item.ingredients.forEach(ing => {
            html += `• ${ing.quantity}x ${ing.name}<br/>`;
          });
          html += `</div>`;
        } else {
          html += `• Unknown ingredients<br/>`;
        }
        html += `</div>`;
      });
    body.innerHTML = html;
  } else {
    body.innerHTML = `<p>${def.description || 'The parchment is blank.'}</p>`;
  }
  
  overlay.style.display = 'flex';
  
  const closeBtn = document.getElementById('parchment-close');
  const closeBtn2 = document.getElementById('parchment-close-btn');
  const hideFn = () => { overlay.style.display = 'none'; };
  if (closeBtn) closeBtn.onclick = hideFn;
  if (closeBtn2) closeBtn2.onclick = hideFn;
}
