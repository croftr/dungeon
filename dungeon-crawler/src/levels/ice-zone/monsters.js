import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';
import { ICE_ZONE_LEVEL } from '../../map.js';

// ─────────────────────────────────────────────────────────────────────────────
//  ICE ZONE (level 71) monsters — only loaded while the party is in the zone.
//  Three Icemen and three Ice Mushrooms spread through the central hall + spine.
//  Asset wiring mirrors the Level 2 Iceman / Ice Mushroom spawns.
// ─────────────────────────────────────────────────────────────────────────────

const _iceman = (id, row, col) =>
  inst(D.iceman, id, row, col,
    asset('/monsters/iceMan-animation/Meshy_AI_Animation_Walking_withSkin.glb'),
    asset('/monsters/iceMan-animation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/iceMan-animation/iceman-attack.mp3'), 0.6, 0, 0, ICE_ZONE_LEVEL, null,
    asset('/monsters/iceMan-animation/Meshy_AI_Animation_Dead_withSkin.glb'),
    asset('/monsters/iceMan-animation/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb'));

const _frostPuffball = (id, row, col) => Object.assign(
  inst(D.frost_puffball, id, row, col,
    asset('/monsters/frost-puffball/idle.glb'),
    null,
    asset('/monsters/frost-puffball/frost-puff.mp3'), 0.58, 0, 0, ICE_ZONE_LEVEL),
  { offsetY: 0.55 },
);

export const iceZoneMonsters = [
  // Icemen — west hall, east hall, and the spine just north of the hall
  _iceman(7100, 8, 3),
  _iceman(7101, 8, 11),
  _iceman(7102, 6, 7),
  // Frost Puffballs — scattered through the hall and the south spine
  _frostPuffball(7103, 7, 5),
  _frostPuffball(7104, 9, 9),
  _frostPuffball(7105, 10, 7),
];
