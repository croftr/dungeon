// ─────────────────────────────────────────────────────────────────────────────
//  WEAPON SKILL VISUAL METADATA & EFFECT FORMATTING
//
//  Maps any item's `weaponSkill` block to a cohesive visual archetype (category,
//  accent color, RGB tuple for CSS alpha tints, crisp inline SVG glyph, short
//  label) and formats its full effect breakdown for tooltips.
// ─────────────────────────────────────────────────────────────────────────────

import { ELEMENTS } from './elements.js';
import { getItemDef, ACTIONS } from './items.js';
import { STATUS_EFFECT_DEFS } from './status-effects.js';

function _hexToRgb(hex) {
  const clean = (hex || '#ffd24a').replace('#', '');
  if (clean.length !== 6) return '255, 210, 74';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

// Crisp 16×16 monochrome SVG glyphs (tinted via currentColor) for HUD pips,
// inventory item badges, and tooltip headers.
const CATEGORY_SVGS = {
  fire: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8.7 1.3c.3 2.4-1.5 3.6-1.5 5.4 0 1 .7 1.7 1.5 1.7 1 0 1.6-.9 1.6-2.1 1.6 1.2 2.7 3 2.7 5.1 0 2.5-2.1 4.1-5 4.1s-5-1.7-5-4.3c0-2.6 1.8-4.7 3.4-6.4.9-.9 1.8-2 2.3-3.5z"/></svg>`,
  ice: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="1.8" x2="8" y2="14.2"/><line x1="2.6" y1="4.9" x2="13.4" y2="11.1"/><line x1="13.4" y1="4.9" x2="2.6" y2="11.1"/><circle cx="8" cy="8" r="1.6" fill="currentColor" stroke="none"/></svg>`,
  lightning: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.6 1.2L3.2 9.1h4.1l-1 5.7 6.5-8.1H8.6l1-5.5z"/></svg>`,
  water: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.5C5.2 5.4 3.4 7.7 3.4 10.2a4.6 4.6 0 0 0 9.2 0C12.6 7.7 10.8 5.4 8 1.5zm-1.4 9.7c-.8-.3-1.4-1.1-1.4-2 0-.5.2-1 .5-1.5.1 1.3.7 2.2 1.8 2.8-.2.4-.5.7-.9.7z"/></svg>`,
  holy: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1l1.7 5.3L15 8l-5.3 1.7L8 15l-1.7-5.3L1 8l5.3-1.7L8 1z"/></svg>`,
  dark: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M10.8 2.1a6 6 0 1 0 3.1 10.9A5.2 5.2 0 0 1 10.8 2.1z"/></svg>`,
  poison: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.6C5.6 5.1 4 7.4 4 9.8a4 4 0 0 0 8 0c0-2.4-1.6-4.7-4-8.2z"/><circle cx="6.4" cy="10.2" r="0.9" fill="#0d120a"/><circle cx="9.6" cy="10.2" r="0.9" fill="#0d120a"/></svg>`,
  drain: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 13.8S2.3 10.2 2.3 6A3.2 3.2 0 0 1 8 4a3.2 3.2 0 0 1 5.7 2c0 4.2-5.7 7.8-5.7 7.8z"/></svg>`,
  stun: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1.4l1.5 3.6 3.9-.6-2.5 3 2.5 3-3.9-.6L8 14.6l-1.5-4.8-3.9.6 2.5-3-2.5-3 3.9.6L8 1.4z"/></svg>`,
  spell: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M8 3.6l1.2 3.2L12.4 8l-3.2 1.2L8 12.4 6.8 9.2 3.6 8l3.2-1.2L8 3.6z" fill="currentColor" stroke="none"/></svg>`,
  flurry: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 13L12.5 3.5"/><path d="M3.5 7.5L8.5 12.5"/><path d="M13 13L3.5 3.5"/></svg>`,
  precision: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="4.5"/><line x1="8" y1="1.5" x2="8" y2="4.5"/><line x1="8" y1="11.5" x2="8" y2="14.5"/><line x1="1.5" y1="8" x2="4.5" y2="8"/><line x1="11.5" y1="8" x2="14.5" y2="8"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/></svg>`,
  physical: `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M13.2 2.2l-5.6 5.6-1.4-1.4-1.2 1.2 1.4 1.4-3.2 3.2 1.2 1.2 3.2-3.2 1.4 1.4 1.2-1.2-1.4-1.4 5.6-5.6V2.2h-.6z"/></svg>`,
};

// Display colors tuned for legibility on dark HUD slots (#120c07) and tooltips.
const CATEGORY_META = {
  fire:      { label: 'Fire',      color: '#ff6430' },
  ice:       { label: 'Ice',       color: '#6ad2f5' },
  lightning: { label: 'Lightning', color: '#f0df54' },
  water:     { label: 'Water',     color: '#4ea2ff' },
  holy:      { label: 'Holy',      color: '#ffe074' },
  dark:      { label: 'Dark',      color: '#b87ae8' },
  poison:    { label: 'Venom',     color: '#56dc60' },
  drain:     { label: 'Drain',     color: '#e8485c' },
  stun:      { label: 'Stun',      color: '#f2b844' },
  spell:     { label: 'Arcane',    color: '#7cc4ff' },
  flurry:    { label: 'Multi-Hit', color: '#f0c860' },
  precision: { label: 'Precision', color: '#f8d870' },
  physical:  { label: 'Skill',     color: '#ffd24a' },
};

const VFX_TO_ELEMENT = {
  'fire-line': 'fire',
  'fire-strike': 'fire',
  'ice-strike': 'ice',
  'lightning-strike': 'lightning',
  'water-strike': 'water',
  'holy-strike': 'holy',
  'dark-strike': 'dark',
};

function _firstElementKey(elemObj) {
  if (!elemObj || typeof elemObj !== 'object') return null;
  for (const key of Object.keys(elemObj)) {
    const base = key.endsWith('Percent') ? key.slice(0, -7) : key;
    if (ELEMENTS[base]) return base;
  }
  return null;
}

/**
 * Resolve an item definition (containing `.weaponSkill`) to a visual theme for
 * HUD badges, item icons, and tooltips. Returns null if the item has no
 * weaponSkill.
 *
 * @param {object|null} itemDef — item definition (with `.weaponSkill`)
 * @returns {{ category: string, label: string, color: string, rgb: string, svg: string } | null}
 */
export function getWeaponSkillTheme(itemDef) {
  const ws = itemDef?.weaponSkill;
  if (!ws || typeof ws !== 'object' || !ws.name) return null;

  let category = null;

  // 1. Explicit elemental damage on the weapon skill itself.
  const wsElem = _firstElementKey(ws.elementalDamage);
  if (wsElem) category = wsElem;

  // 2. Spell-based weapon skill → inherit spell element, or 'spell' for utility/buff spells.
  if (!category && ws.spell) {
    const spellDef = getItemDef(ws.spell);
    if (spellDef?.element && CATEGORY_META[spellDef.element]) {
      category = spellDef.element;
    } else {
      category = 'spell';
    }
  }

  // 3. Life-drain skills.
  if (!category && (ws.lifeSteal || ws.lifeStealMaxHpPct)) {
    category = 'drain';
  }

  // 4. Poison/venom infliction (or weapon-native poison flurry like Coldblood Kris).
  const inflictsPoison = Array.isArray(ws.inflict)
    && ws.inflict.some(inf => /poison/i.test(inf?.effectId ?? ''));
  const weaponHasPoison = Array.isArray(itemDef?.onHitEffects)
    && itemDef.onHitEffects.some(e => /poison/i.test(e?.effectId ?? ''));
  if (!category && (inflictsPoison || (weaponHasPoison && /venom|poison/i.test(ws.name)))) {
    category = 'poison';
  }

  // 5. Explicit elemental VFX hint.
  if (!category && ws.vfx && VFX_TO_ELEMENT[ws.vfx]) {
    category = VFX_TO_ELEMENT[ws.vfx];
  }

  // 6. Elemental weapon whose skill amplifies its own attacks (e.g. Flame/Ice Greataxe Rampage).
  if (!category) {
    const itemElem = _firstElementKey(itemDef?.elementalDamage);
    if (itemElem) category = itemElem;
  }

  // 7. Guaranteed stun (e.g. Sundering Rend, Entangling Roots).
  if (!category && ws.guaranteedStun) {
    category = 'stun';
  }

  // 8. Multi-hit physical flurries (Twin Slash, Hail of Thorns, Double Smash, etc.).
  if (!category && (ws.hits ?? 1) > 1) {
    category = 'flurry';
  }

  // 9. Guaranteed crit / hit precision shots (Piercing Bolt).
  if (!category && (ws.guaranteedCrit || ws.guaranteedHit)) {
    category = 'precision';
  }

  if (!category || !CATEGORY_META[category]) {
    category = 'physical';
  }

  const meta = CATEGORY_META[category];
  return {
    category,
    label: meta.label,
    color: meta.color,
    rgb: _hexToRgb(meta.color),
    svg: CATEGORY_SVGS[category] ?? CATEGORY_SVGS.physical,
  };
}

/**
 * Format all active mechanical effects of a weapon skill into structured rows
 * for tooltip rendering. Covers spells, multi-hit counts, elemental damage,
 * guaranteed hit/crit/stun, status inflictions, and life drain.
 *
 * @param {object} ws — itemDef.weaponSkill
 * @param {object|null} [itemDef] — parent item definition (for attackType wording)
 * @returns {Array<{ label: string, value: string, color: string, symbol?: string }>}
 */
export function formatWeaponSkillEffects(ws, itemDef = null) {
  if (!ws) return [];
  const rows = [];
  const hits = Math.max(1, ws.hits ?? 1);

  if (ws.spell) {
    const spellDef = getItemDef(ws.spell);
    const spellName = spellDef?.name ?? ws.spell;
    const elemDef = spellDef?.element ? ELEMENTS[spellDef.element] : null;
    rows.push({
      label: `Casts ${spellName}`,
      value: hits > 1 ? `×${hits} · no mana` : 'no mana',
      color: elemDef?.color ?? '#90c8ff',
      symbol: elemDef?.symbol ?? '',
    });
  } else if (hits > 1) {
    const noun = itemDef?.attackType === ACTIONS.SHOOT ? 'shots' : 'strikes';
    rows.push({
      label: 'Multi-Hit',
      value: `×${hits} ${noun}`,
      color: '#f0c860',
    });
  }

  if (ws.elementalDamage) {
    for (const [key, value] of Object.entries(ws.elementalDamage)) {
      const elemDef = ELEMENTS[key];
      const color = elemDef?.color ?? '#c8b080';
      const symbol = elemDef?.symbol ?? '';
      const label = elemDef?.name ?? (key.charAt(0).toUpperCase() + key.slice(1));
      const sign = value >= 0 ? '+' : '';
      rows.push({
        label,
        value: `${sign}${value} dmg`,
        color,
        symbol,
      });
    }
  }

  if (ws.guaranteedCrit) {
    rows.push({
      label: 'Critical Hit',
      value: 'guaranteed',
      color: '#ffd24a',
    });
  }

  if (ws.guaranteedHit) {
    rows.push({
      label: 'Accuracy',
      value: 'cannot miss',
      color: '#c8e0ff',
    });
  }

  if (ws.guaranteedStun) {
    rows.push({
      label: 'Stun',
      value: 'guaranteed',
      color: '#e8d24a',
    });
  }

  for (const inf of (ws.inflict ?? [])) {
    const effDef = STATUS_EFFECT_DEFS[inf.effectId];
    const color = effDef?.color ?? '#80ff80';
    const baseTick = effDef?.tickDamage ?? 0;
    const totalTick = baseTick + (inf.tickDamageBonus ?? 0);
    const detail = (effDef?.tickInterval && totalTick) ? `${totalTick}/${effDef.tickInterval}s` : 'guaranteed';
    rows.push({
      label: effDef?.name ?? inf.effectId,
      value: detail,
      color,
    });
  }

  if (ws.lifeStealMaxHpPct) {
    rows.push({
      label: 'Life Drain',
      value: `${Math.round(ws.lifeStealMaxHpPct * 100)}% max HP`,
      color: '#e0485c',
    });
  }

  if (ws.lifeSteal) {
    rows.push({
      label: 'Life Drain',
      value: `${Math.round(ws.lifeSteal * 100)}%`,
      color: '#e0485c',
    });
  }

  return rows;
}

/**
 * Valid weapon-skill VFX ids handled by `_dispatchWeaponSkillVFX`.
 */
export const WEAPON_SKILL_VFX_IDS = Object.freeze([
  'lightning-strike',
  'holy-strike',
  'water-strike',
  'ice-strike',
  'dark-strike',
  'fire-line',
  'fire-strike',
  'poison-strike',
  'blood-drain',
  'physical-burst',
  'roots-snare',
]);

const CATEGORY_DEFAULT_VFX = {
  fire:      'fire-strike',
  ice:       'ice-strike',
  lightning: 'lightning-strike',
  water:     'water-strike',
  holy:      'holy-strike',
  dark:      'dark-strike',
  poison:    'poison-strike',
  drain:     'blood-drain',
  stun:      'physical-burst',
  flurry:    'physical-burst',
  precision: 'physical-burst',
  physical:  'physical-burst',
};

/**
 * Resolve the 3D particle VFX id for a non-spell weapon skill.
 * Explicit `ws.vfx` wins; otherwise derives a tailored archetype VFX so no
 * weapon skill ever fires silently without impact visuals.
 *
 * @param {object|null} itemDef
 * @returns {string|null}
 */
export function resolveWeaponSkillVfxId(itemDef) {
  const ws = itemDef?.weaponSkill;
  if (!ws || ws.spell) return null;
  if (ws.vfx) return ws.vfx;
  if (/root|thorn|vine/i.test(ws.name ?? '') && ws.guaranteedStun) {
    return 'roots-snare';
  }
  const theme = getWeaponSkillTheme(itemDef);
  return CATEGORY_DEFAULT_VFX[theme?.category ?? 'physical'] ?? 'physical-burst';
}

/**
 * Convert a theme's hex color string (`"#ff6430"`) into a Three.js integer hex.
 */
export function getWeaponSkillColorHex(itemDef) {
  const theme = getWeaponSkillTheme(itemDef);
  if (!theme?.color) return null;
  const n = parseInt(theme.color.replace('#', ''), 16);
  return Number.isFinite(n) ? n : null;
}
