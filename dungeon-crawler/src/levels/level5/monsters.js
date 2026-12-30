import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 5 – Hall of Heroes (Webbed Outer Passages & Labyrinth)
//
//  Four Dread Weaver giant spiders lurk across the cobwebbed outer corridors
//  and expanded East/South wings. They walk straight through intact cobwebs,
//  telegraph their presence with eerie chittering, and stay out of the safe
//  central Hall of Heroes on patrol.
// ─────────────────────────────────────────────────────────────────────────────

function _makeDreadWeaver(id, row, col, bounds) {
  const m = inst(
    D.dread_weaver,
    id,
    row, col,
    asset('/monsters/giant-spider/idle.glb'),
    null,
    asset('/monsters/giant-spider/attack.mp3'),
    0.9, 0, 0, 5,
    { bounds, speed: 0.45, waitTime: 2.2 },
  );
  m.offsetY = 0.45;
  m.passThroughCobwebs = true;
  m.proceduralAnim = 'spider';
  m.aggroRange = 2;
  m.leashRange = 5; // Easily avoided if you escape back out of the corridors
  m.tauntSound = asset('/monsters/giant-spider/taunt.mp3');
  m.tauntSoundRadius = 5;
  // Never wander into the safe central Hall of Heroes while patrolling
  m.patrolExclude = { minRow: 8, maxRow: 16, minCol: 8, maxCol: 17 };
  return m;
}

export const level5Monsters = [
  // 1. North & West Gallery Stalker
  _makeDreadWeaver(550, 2, 10,  { minRow: 1,  maxRow: 21, minCol: 2,  maxCol: 17 }),
  // 2. Far-East Wing & NE Gallery Lurker
  _makeDreadWeaver(551, 8, 25,  { minRow: 2,  maxRow: 16, minCol: 22, maxCol: 27 }),
  // 3. South Gallery & SW Wing Prowler
  _makeDreadWeaver(552, 27, 7,  { minRow: 21, maxRow: 27, minCol: 2,  maxCol: 17 }),
  // 4. Deep SE Webbed Labyrinth Weaver
  _makeDreadWeaver(553, 21, 25, { minRow: 16, maxRow: 27, minCol: 17, maxCol: 27 }),

  // Treasure Goblin — spawns once on Level 5 (East Wing outer passages), vanishes after 60s
  Object.assign(inst(D.treasureGoblin, 599, 11, 26,
    asset('/monsters/treasure-goblin/idle.glb'),
    null, null, 0.45, 0, 0, 5,
    { bounds: { minRow: 7, maxRow: 16, minCol: 22, maxCol: 28 }, speed: 0.7, waitTime: 1.8 },
    asset('/monsters/treasure-goblin/dead.glb'),
    asset('/monsters/treasure-goblin/getting-hit.glb'),
    asset('/monsters/treasure-goblin/walking.glb')), { passThroughCobwebs: true }),

  // Spiderlings — darting through the webbed outer passages of the Hall of Heroes
  Object.assign(inst(D.spiderling, 598, 12, 3,
    asset('/monsters/spiderling/idle.glb'),
    null, null, 0.22, 0, 0, 5,
    { bounds: { minRow: 6, maxRow: 18, minCol: 2, maxCol: 7 }, speed: 0.85, waitTime: 0.9 }), { passThroughCobwebs: true }),

  Object.assign(inst(D.spiderling, 597, 3, 12,
    asset('/monsters/spiderling/idle.glb'),
    null, null, 0.22, 0, 0, 5,
    { bounds: { minRow: 2, maxRow: 7, minCol: 8, maxCol: 17 }, speed: 0.85, waitTime: 0.9 }), { passThroughCobwebs: true }),
];
