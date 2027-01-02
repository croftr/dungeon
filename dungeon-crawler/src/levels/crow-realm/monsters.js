import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';
import { CROW_REALM_LEVEL } from '../../map.js';

// ─────────────────────────────────────────────────────────────────────────────
//  CROW REALM (level 60) monsters — only loaded while the party is in the realm.
//  Coordinates match the old in-Level-2 crow region (see crow-realm/map.js).
// ─────────────────────────────────────────────────────────────────────────────

export const crowRealmMonsters = [

  // Crow Wizard — in the bigger room at the east end (row 8, col 55)
  inst(D.crow_wizard, 450, 8, 55,
    asset('/monsters/corvid-wizard/idle.glb'),
    asset('/monsters/corvid-wizard/standard-attack.glb'),
    asset('/monsters/corvid-wizard/standard-attack.mp3'),
    0.58, 0, 0, CROW_REALM_LEVEL, null,
    asset('/monsters/corvid-wizard/dead.glb'),
    asset('/monsters/corvid-wizard/getting-hit.glb'),
    asset('/monsters/corvid-wizard/walking.glb'),
    null,
    asset('/monsters/corvid-wizard/combat-idle.glb')),

  // Summoned Crows — four individual corvid familiars guarding each of the two
  // small rooms east of the entry room, both before the Crow Wizard's chamber.
  //   Small Room 1 (rows 7-9, cols 40-42): N (7,41) S (9,41) W (8,40) E (8,42)
  //   Small Room 2 (rows 7-9, cols 46-48): N (7,47) S (9,47) W (8,46) E (8,48)
  ...[
    [460, 7, 41], [461, 9, 41], [462, 8, 40], [463, 8, 42], // Small Room 1
    [464, 7, 47], [465, 9, 47], [466, 8, 46], [467, 8, 48], // Small Room 2
  ].map(([id, row, col]) =>
    inst(D.summoned_crow, id, row, col,
      asset('/monsters/crow-familiar/idle.glb'),
      asset('/monsters/crow-familiar/attack1.glb'),
      asset('/monsters/crow-familiar/attack1.mp3'),
      0.48, 0, 0, CROW_REALM_LEVEL, null,
      asset('/monsters/crow-familiar/dead.glb'),
      asset('/monsters/crow-familiar/getting-hit.glb'),
      asset('/monsters/crow-familiar/walking.glb'),
      null,
      asset('/monsters/crow-familiar/combat-idle.glb'))),
];
