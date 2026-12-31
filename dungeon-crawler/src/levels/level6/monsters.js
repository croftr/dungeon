import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 6 – "The Goblin Gate" Practice Level
// ─────────────────────────────────────────────────────────────────────────────

export const level6Monsters = [
  // Single goblin cutthroat in the small room — easy intro fight
  inst(D.goblin_cutthroat, 600, 7, 5,
    asset('/monsters/goblin-cutthroat/idle.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.mp3'), 0.55, 0, 0, 6, null,
    asset('/monsters/goblin-cutthroat/dead.glb'),
    asset('/monsters/goblin-cutthroat/getting-hit.glb'),
    asset('/monsters/goblin-cutthroat/walking.glb'),
    null,
    asset('/monsters/goblin-cutthroat/combat-idle.glb')),
];
