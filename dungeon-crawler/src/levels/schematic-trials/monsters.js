import { inst } from '../../monster-factory.js';
import { MONSTER_DEFS as D } from '../../monster-defs.js';
import { asset } from '../../assets.js';

// ─────────────────────────────────────────────────────────────────────────────
//  SCHEMATIC TRIALS (Level 50) – The Labyrinth
//  The Eye-Tyrant patrols the far northern wing (rows 1–5, cols 3–11), well
//  away from the southern entry hub (row 12, col 7). Once alerted it will
//  pursue the party anywhere through the maze.
// ─────────────────────────────────────────────────────────────────────────────

export const schematicTrialsMonsters = [
  Object.assign(
    inst(D.eye_tyrant, 500, 3, 7,
      asset('/monsters/eye-tyrant/idle.glb'),
      null, null,
      0.70, 0, 0, 50,
      { bounds: { minRow: 1, maxRow: 5, minCol: 3, maxCol: 11 }, speed: 0.45, waitTime: 1.8 }),
    { offsetY: 1.02 }
  ),
];
