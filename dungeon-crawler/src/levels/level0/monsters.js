import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 0 – The Starter Room
//  Only the training dummy lives here — no combat monsters.
// ─────────────────────────────────────────────────────────────────────────────

const _dummy = inst(D.dummy, 10, 7, 23,
    null, // no idle animation — dummy stands still
    asset('/monsters/dummy-annimation/dummy-attack.glb'),
    null, 0.5, 0, 0, 0, // level = 0
    null, // patrol
    null, // glbDeath
    asset('/monsters/dummy-annimation/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb')); // glbHit

// Dev-tool fields for the Training Console (not persisted across reloads)
_dummy.faceSouth = true;
_dummy.combatMode = false;
_dummy.drainStamina = false;
_dummy.originalStats = { ...D.dummy.stats };
_dummy.originalAttackSpeed = D.dummy.attackSpeed;

const _ironWarden = inst(D.iron_warden, 11, 11, 21,
    asset('/monsters/iron-warden/idle.glb'),
    asset('/monsters/iron-warden/standard-attack.glb'),
    asset('/monsters/iron-warden/attack-sound.mp3'),
    0.5625, 0, 0, -1,
    null, // patrol
    asset('/monsters/iron-warden/dying.glb'),
    asset('/monsters/iron-warden/getting-hit.glb'),
    asset('/monsters/iron-warden/walking.glb'),
    null, // glbIdleAlt
    asset('/monsters/iron-warden/combat-idle.glb'));

// Arena-only template (level = -1) so the classic Ogre remains fightable as a
// variant in the Essentiary without spawning in any main dungeon level.
const _classicOgre = inst(D.ogre, 12, 11, 21,
    asset('/monsters/ogre/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/ogre/Meshy_AI_Animation_Punch_Combo_withSkin.glb'),
    asset('/monsters/ogre/ogre.mp3'),
    0.7, 0, 0, -1,
    null, // patrol
    asset('/monsters/ogre/Meshy_AI_Animation_Dead_withSkin.glb'),
    asset('/monsters/ogre/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb'),
    asset('/monsters/ogre/Meshy_AI_Animation_Walking_withSkin.glb'),
    asset('/monsters/ogre/Meshy_AI_Animation_Idle_03_withSkin.glb'),
    asset('/monsters/ogre/combat-idle.glb'));

// Test spawn in Level 0 east room (right off the starter room) for evaluating
// the new Crypt Mummy before replacing Level 1 mummies.
const _cryptMummy = inst(D.crypt_mummy, 13, 10, 19,
    asset('/monsters/crypt-mummy/idle.glb'),
    asset('/monsters/crypt-mummy/slam-attack.glb'),
    asset('/monsters/crypt-mummy/slam-attack.mp3'),
    0.62, 0, 0, 0,
    { bounds: { minRow: 9, maxRow: 12, minCol: 17, maxCol: 21 }, speed: 0.4, waitTime: 1.5 },
    asset('/monsters/crypt-mummy/dead.glb'),
    asset('/monsters/crypt-mummy/getting-hit.glb'),
    asset('/monsters/crypt-mummy/walking.glb'),
    null,
    asset('/monsters/crypt-mummy/combat-idle.glb'));

export const level0Monsters = [_dummy, _ironWarden, _classicOgre, _cryptMummy];
