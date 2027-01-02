import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';

const _puffball = (id, row, col) => Object.assign(
  inst(D.puffball, id, row, col,
    asset('/monsters/puffball/idle.glb'),
    null,
    asset('/monsters/puffball/spore-puff.mp3'), 0.58, 0, 0, 1),
  { offsetY: 0.55 },
);

// ─────────────────────────────────────────────────────────────────────────────
//  LEVEL 1 – The Western Dungeon (Expanded 56×54 layout)
// ─────────────────────────────────────────────────────────────────────────────

export const level1Monsters = [
  // North passage (behind the portcullis at row 13, col 21)
  inst(D.treekin, 0, 8, 21,
    asset('/monsters/treekin-animation/Meshy_AI_Animation_Walking_withSkin.glb'),
    asset('/monsters/treekin-animation/Meshy_AI_Animation_mage_soell_cast_withSkin.glb'),
    asset('/monsters/treekin-animation/treeKin-attack.mp3'), 0.45, 0, 0, 1, null,
    asset('/monsters/treekin-animation/Meshy_AI_Animation_Dead_withSkin.glb'),
    asset('/monsters/treekin-animation/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb')),

  // West-north loop corridor
  inst(D.goblin_warrior, 1, 20, 12,
    asset('/monsters/goblin-warrior/idle.glb'),
    asset('/monsters/goblin-warrior/slash-attack.glb'),
    asset('/monsters/goblin-warrior/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 17, maxRow: 23, minCol: 12, maxCol: 12 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-warrior/dead.glb'),
    asset('/monsters/goblin-warrior/getting-hit.glb'),
    asset('/monsters/goblin-warrior/walking.glb'),
    null,
    asset('/monsters/goblin-warrior/combat-idle.glb')),

  // Central-south corridor
  inst(D.night_goblin, 2, 31, 14,
    asset('/monsters/night-goblin/idle.glb'),
    asset('/monsters/night-goblin/single-attack.glb'),
    asset('/monsters/night-goblin/goblin-attack.wav'), 0.45, 0, 0, 1,
    { bounds: { minRow: 31, maxRow: 31, minCol: 12, maxCol: 17 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/night-goblin/dead.glb'),
    null,
    asset('/monsters/night-goblin/walking.glb'),
    null,
    asset('/monsters/night-goblin/cobat-idle.glb')),

  // Fungal southern alcoves
  _puffball(3, 34, 29),

  _puffball(4, 34, 28),

  // Central-South Big Room - Goblin Hideout/Den (1 warrior, 2 cutthroats)
  inst(D.goblin_warrior, 7, 35, 16,
    asset('/monsters/goblin-warrior/idle.glb'),
    asset('/monsters/goblin-warrior/slash-attack.glb'),
    asset('/monsters/goblin-warrior/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 15, maxCol: 20 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-warrior/dead.glb'),
    asset('/monsters/goblin-warrior/getting-hit.glb'),
    asset('/monsters/goblin-warrior/walking.glb'),
    null,
    asset('/monsters/goblin-warrior/combat-idle.glb')),

  inst(D.goblin_cutthroat, 28, 36, 19,
    asset('/monsters/goblin-cutthroat/idle.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 15, maxCol: 20 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-cutthroat/dead.glb'),
    asset('/monsters/goblin-cutthroat/getting-hit.glb'),
    asset('/monsters/goblin-cutthroat/walking.glb'),
    null,
    asset('/monsters/goblin-cutthroat/combat-idle.glb')),

  inst(D.goblin_cutthroat, 29, 36, 16,
    asset('/monsters/goblin-cutthroat/idle.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 15, maxCol: 20 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-cutthroat/dead.glb'),
    asset('/monsters/goblin-cutthroat/getting-hit.glb'),
    asset('/monsters/goblin-cutthroat/walking.glb'),
    null,
    asset('/monsters/goblin-cutthroat/combat-idle.glb')),

  // Grand southern corridor (ice tile at row 46, col 15)
  inst(D.ice_troll, 5, 46, 15,
    asset('/monsters/ice-troll/idle.glb'),
    asset('/monsters/ice-troll/frost-smash.glb'),
    asset('/monsters/ice-troll/frost-smash.mp3'), 0.68, 0, 0, 1, null,
    asset('/monsters/ice-troll/dead.glb'),
    asset('/monsters/ice-troll/getting-hit.glb'),
    asset('/monsters/ice-troll/walking.glb'),
    null,
    asset('/monsters/ice-troll/combat-idle.glb')),

  // Two-Headed Ogre boss in the north-west room (rows 3–7, cols 3–7) — on patrol
  inst(D.two_headed_ogre, 21, 5, 5,
    asset('/monsters/two-headed-ogre/idle.glb'),
    asset('/monsters/two-headed-ogre/club-smash.glb'),
    asset('/monsters/two-headed-ogre/club-smash.mp3'), 0.72, 0, 0, 1,
    { bounds: { minRow: 3, maxRow: 7, minCol: 3, maxCol: 7 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/two-headed-ogre/dead.glb'),
    asset('/monsters/two-headed-ogre/getting-hit.glb'),
    asset('/monsters/two-headed-ogre/walking.glb'),
    null,
    asset('/monsters/two-headed-ogre/combat-idle.glb')),

  // Goblin Cutthroat guard in the vertical passage leading north to the Ogre room
  inst(D.goblin_cutthroat, 23, 12, 3,
    asset('/monsters/goblin-cutthroat/idle.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 10, maxRow: 14, minCol: 3, maxCol: 3 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-cutthroat/dead.glb'),
    asset('/monsters/goblin-cutthroat/getting-hit.glb'),
    asset('/monsters/goblin-cutthroat/walking.glb'),
    null,
    asset('/monsters/goblin-cutthroat/combat-idle.glb')),

  // Treekin along the long north corridor toward the Sarcophagus chamber
  inst(D.treekin, 61, 3, 28,
    asset('/monsters/treekin-animation/Meshy_AI_Animation_Walking_withSkin.glb'),
    asset('/monsters/treekin-animation/Meshy_AI_Animation_mage_soell_cast_withSkin.glb'),
    asset('/monsters/treekin-animation/treeKin-attack.mp3'), 0.45, 0, 0, 1, null,
    asset('/monsters/treekin-animation/Meshy_AI_Animation_Dead_withSkin.glb'),
    asset('/monsters/treekin-animation/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb')),

  // Two independent mummies wandering the small chest room south of the Sarcophagus
  // chamber (portcullis at (8, 37), chest at (10, 37)).
  inst(D.mummy, 110, 9, 36,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/mummy-annimation/mummy-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 9, maxRow: 10, minCol: 36, maxCol: 38 }, speed: 0.4, waitTime: 1.5, exclude: { minRow: 10, maxRow: 10, minCol: 37, maxCol: 37 } },
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Dead_withSkin.glb'),
    null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Walking_withSkin.glb')),

  inst(D.mummy, 111, 9, 38,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/mummy-annimation/mummy-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 9, maxRow: 10, minCol: 36, maxCol: 38 }, speed: 0.4, waitTime: 1.5, exclude: { minRow: 10, maxRow: 10, minCol: 37, maxCol: 37 } },
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Dead_withSkin.glb'),
    null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Walking_withSkin.glb')),

  // Two Puffballs gating the long thin corridor (col 29, rows 24–30)
  // leading north to the Fungal Spell Cabinet room (replaces the old mushroom quartet).
  _puffball(75, 28, 29),
  _puffball(76, 26, 29),

  // Mid-West Goblin War-Camp / Hideout #2 (2 warriors, 1 cutthroat)
  inst(D.goblin_warrior, 25, 28, 6,
    asset('/monsters/goblin-warrior/idle.glb'),
    asset('/monsters/goblin-warrior/slash-attack.glb'),
    asset('/monsters/goblin-warrior/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 27, maxRow: 30, minCol: 5, maxCol: 9 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-warrior/dead.glb'),
    asset('/monsters/goblin-warrior/getting-hit.glb'),
    asset('/monsters/goblin-warrior/walking.glb'),
    null,
    asset('/monsters/goblin-warrior/combat-idle.glb')),

  inst(D.goblin_warrior, 30, 29, 8,
    asset('/monsters/goblin-warrior/idle.glb'),
    asset('/monsters/goblin-warrior/slash-attack.glb'),
    asset('/monsters/goblin-warrior/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 27, maxRow: 30, minCol: 5, maxCol: 9 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-warrior/dead.glb'),
    asset('/monsters/goblin-warrior/getting-hit.glb'),
    asset('/monsters/goblin-warrior/walking.glb'),
    null,
    asset('/monsters/goblin-warrior/combat-idle.glb')),

  inst(D.goblin_cutthroat, 31, 29, 6,
    asset('/monsters/goblin-cutthroat/idle.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 27, maxRow: 30, minCol: 5, maxCol: 9 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-cutthroat/dead.glb'),
    asset('/monsters/goblin-cutthroat/getting-hit.glb'),
    asset('/monsters/goblin-cutthroat/walking.glb'),
    null,
    asset('/monsters/goblin-cutthroat/combat-idle.glb')),

  // Remaining roaming goblins (SW Pillared Hall & south hallway)
  inst(D.goblin_cutthroat, 26, 37, 8,
    asset('/monsters/goblin-cutthroat/idle.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.glb'),
    asset('/monsters/goblin-cutthroat/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 35, maxRow: 38, minCol: 5, maxCol: 10 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-cutthroat/dead.glb'),
    asset('/monsters/goblin-cutthroat/getting-hit.glb'),
    asset('/monsters/goblin-cutthroat/walking.glb'),
    null,
    asset('/monsters/goblin-cutthroat/combat-idle.glb')),

  inst(D.goblin_warrior, 27, 41, 32,
    asset('/monsters/goblin-warrior/idle.glb'),
    asset('/monsters/goblin-warrior/slash-attack.glb'),
    asset('/monsters/goblin-warrior/slash-attack.mp3'), 0.55, 0, 0, 1,
    { bounds: { minRow: 41, maxRow: 41, minCol: 28, maxCol: 36 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/goblin-warrior/dead.glb'),
    asset('/monsters/goblin-warrior/getting-hit.glb'),
    asset('/monsters/goblin-warrior/walking.glb'),
    null,
    asset('/monsters/goblin-warrior/combat-idle.glb')),

  // Mummies in the secret room (Rows 3–6, Cols 41–44)
  inst(D.mummy, 101, 4, 42,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/mummy-annimation/mummy-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 3, maxRow: 6, minCol: 41, maxCol: 44 }, speed: 0.4, waitTime: 1.5 },
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Dead_withSkin.glb'),
    null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Walking_withSkin.glb')),

  inst(D.mummy, 102, 5, 42,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/mummy-annimation/mummy-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 3, maxRow: 6, minCol: 41, maxCol: 44 }, speed: 0.4, waitTime: 1.5 },
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Dead_withSkin.glb'),
    null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Walking_withSkin.glb')),

  inst(D.mummy, 103, 6, 42,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/mummy-annimation/mummy-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 3, maxRow: 6, minCol: 41, maxCol: 44 }, speed: 0.4, waitTime: 1.5 },
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Dead_withSkin.glb'),
    null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Walking_withSkin.glb')),

  // Night Goblins in the Goblin room (Rows 24–26, Cols 39–43)
  inst(D.night_goblin, 108, 25, 40,
    asset('/monsters/night-goblin/idle.glb'),
    asset('/monsters/night-goblin/single-attack.glb'),
    asset('/monsters/night-goblin/goblin-attack.wav'), 0.45, 0, 0, 1,
    { bounds: { minRow: 24, maxRow: 26, minCol: 40, maxCol: 43 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/night-goblin/dead.glb'),
    null,
    asset('/monsters/night-goblin/walking.glb'),
    null,
    asset('/monsters/night-goblin/cobat-idle.glb')),

  inst(D.night_goblin, 109, 25, 42,
    asset('/monsters/night-goblin/idle.glb'),
    asset('/monsters/night-goblin/single-attack.glb'),
    asset('/monsters/night-goblin/goblin-attack.wav'), 0.45, 0, 0, 1,
    { bounds: { minRow: 24, maxRow: 26, minCol: 40, maxCol: 43 }, speed: 0.45, waitTime: 2.0 },
    asset('/monsters/night-goblin/dead.glb'),
    null,
    asset('/monsters/night-goblin/walking.glb'),
    null,
    asset('/monsters/night-goblin/cobat-idle.glb')),

  // Plague Zombies in the Zombie room (Rows 34–37, Cols 40–43)
  inst(D.plague_zombie, 105, 35, 41,
    asset('/monsters/plague-zombie/idle.glb'),
    asset('/monsters/plague-zombie/claw-swipe.glb'),
    asset('/monsters/plague-zombie/claw-swipe.mp3'), 0.50, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 40, maxCol: 43 }, speed: 0.4, waitTime: 2.0 },
    asset('/monsters/plague-zombie/dead.glb'),
    asset('/monsters/plague-zombie/getting-hit.glb'),
    asset('/monsters/plague-zombie/walking.glb'),
    null,
    asset('/monsters/plague-zombie/combat-idle.glb')),

  inst(D.plague_zombie, 106, 35, 42,
    asset('/monsters/plague-zombie/idle.glb'),
    asset('/monsters/plague-zombie/claw-swipe.glb'),
    asset('/monsters/plague-zombie/claw-swipe.mp3'), 0.50, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 40, maxCol: 43 }, speed: 0.4, waitTime: 2.0 },
    asset('/monsters/plague-zombie/dead.glb'),
    asset('/monsters/plague-zombie/getting-hit.glb'),
    asset('/monsters/plague-zombie/walking.glb'),
    null,
    asset('/monsters/plague-zombie/combat-idle.glb')),

  inst(D.plague_zombie, 107, 36, 42,
    asset('/monsters/plague-zombie/idle.glb'),
    asset('/monsters/plague-zombie/claw-swipe.glb'),
    asset('/monsters/plague-zombie/claw-swipe.mp3'), 0.50, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 40, maxCol: 43 }, speed: 0.4, waitTime: 2.0 },
    asset('/monsters/plague-zombie/dead.glb'),
    asset('/monsters/plague-zombie/getting-hit.glb'),
    asset('/monsters/plague-zombie/walking.glb'),
    null,
    asset('/monsters/plague-zombie/combat-idle.glb')),

  inst(D.zombie, 106, 35, 42,
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Idle_3_withSkin.glb'),
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/zombie-animation/zombie-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 40, maxCol: 43 }, speed: 0.4, waitTime: 2.0 },
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Dead_withSkin.glb'),
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb'),
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Walking_withSkin.glb'),
    null,
    asset('/monsters/zombie-animation/zombie-combat-idle.glb')),

  inst(D.zombie, 107, 36, 42,
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Idle_3_withSkin.glb'),
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/zombie-animation/zombie-attack.mp3'), 0.45, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 40, maxCol: 43 }, speed: 0.4, waitTime: 2.0 },
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Dead_withSkin.glb'),
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Hit_Reaction_1_withSkin.glb'),
    asset('/monsters/zombie-animation/Meshy_AI_Animation_Walking_withSkin.glb'),
    null,
    asset('/monsters/zombie-animation/zombie-combat-idle.glb')),

  // Puffballs flanking the Spell Cabinet at the north end of the Fungal room
  // (row 22, cols 28 & 30 — cabinet sits between them at row 22, col 29).
  _puffball(72, 22, 28),

  _puffball(73, 22, 30),

  // Mummy in the Level 1 hidden pit arrival room (row 51, col 3)
  inst(D.mummy, 104, 51, 3,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Idle_withSkin.glb'),
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Double_Combo_Attack_withSkin.glb'),
    asset('/monsters/mummy-annimation/mummy-attack.mp3'), 0.45, 0, 0, 1, null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Dead_withSkin.glb'),
    null,
    asset('/monsters/mummy-annimation/Meshy_AI_Animation_Walking_withSkin.glb')),

  // Treasure Goblin — spawns once deep in Level 1, flees when spotted and vanishes after 60s
  inst(D.treasureGoblin, 199, 14, 44,
    asset('/monsters/treasure-goblin/idle.glb'),
    null, null, 0.45, 0, 0, 1,
    { bounds: { minRow: 11, maxRow: 17, minCol: 41, maxCol: 47 }, speed: 0.7, waitTime: 1.8 },
    asset('/monsters/treasure-goblin/dead.glb'),
    asset('/monsters/treasure-goblin/getting-hit.glb'),
    asset('/monsters/treasure-goblin/walking.glb')),

  // ── Post-Ogre Critters (all 8 types spawn once Ogre id=21 is slain) ───────
  inst(D.rat, 198, 35, 17,
    asset('/monsters/rat/idle.glb'),
    null, null, 0.44, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 37, minCol: 15, maxCol: 20 }, speed: 0.5, waitTime: 1.5 },
    null, null, asset('/monsters/rat/walking.glb')),

  inst(D.cryptScarab, 197, 8, 25,
    asset('/monsters/crypt-scarab/idle.glb'),
    null, null, 0.40, 0, 0, 1,
    { bounds: { minRow: 5, maxRow: 11, minCol: 22, maxCol: 28 }, speed: 0.55, waitTime: 1.5 }),

  inst(D.caveToad, 196, 16, 19,
    asset('/monsters/cave-toad/idle.glb'),
    null, null, 0.30, 0, 0, 1,
    { bounds: { minRow: 13, maxRow: 19, minCol: 16, maxCol: 22 }, speed: 0.45, waitTime: 1.8 }),

  Object.assign(inst(D.spiderling, 195, 25, 39,
    asset('/monsters/spiderling/idle.glb'),
    null, null, 0.44, 0, 0, 1,
    { bounds: { minRow: 22, maxRow: 28, minCol: 36, maxCol: 42 }, speed: 0.55, waitTime: 1.4 }), { passThroughCobwebs: true }),

  inst(D.cinderSalamander, 194, 30, 34,
    asset('/monsters/cinder-salamander/idle.glb'),
    null, null, 0.48, 0, 0, 1,
    { bounds: { minRow: 27, maxRow: 33, minCol: 31, maxCol: 37 }, speed: 0.55, waitTime: 1.5 },
    null, null, asset('/monsters/cinder-salamander/walking.glb')),

  inst(D.frostMite, 193, 36, 5,
    asset('/monsters/frost-mite/idle.glb'),
    null, null, 0.40, 0, 0, 1,
    { bounds: { minRow: 33, maxRow: 39, minCol: 2, maxCol: 8 }, speed: 0.5, waitTime: 1.5 }),

  Object.assign(inst(D.dungeonBat, 192, 37, 41,
    asset('/monsters/dungeon-bat/idle.glb'),
    null, null, 0.56, 0, 0, 1,
    { bounds: { minRow: 34, maxRow: 40, minCol: 38, maxCol: 44 }, speed: 0.6, waitTime: 1.3 }), { offsetY: 1.25 }),

  inst(D.mushroomSprite, 191, 45, 6,
    asset('/monsters/mushroom-sprite/idle.glb'),
    null, null, 0.52, 0, 0, 1,
    { bounds: { minRow: 42, maxRow: 48, minCol: 3, maxCol: 9 }, speed: 0.45, waitTime: 1.6 },
    null, null, asset('/monsters/mushroom-sprite/walking.glb')),
];
