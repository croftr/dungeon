// Schematic Trials (Level 50) — a compact 15×15 labyrinth reached via the swirl
// portal in Level 1's SW corner. Player spawns in the southern entry hub
// (row 12, col 7) facing north. Short maze corridors lead to four gated
// dead-end alcoves in the NW, NE, SW, and SE corners, while the Eye-Tyrant
// patrols the far northern wing (rows 1–5) until alerted.
export const schematicTrialsMap = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 0
  [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1], // row 1  ← NW chest (1,1)  | NE chest (1,13)
  [1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1], // row 2  ← NW gate (2,1)   | NE gate (2,13)
  [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1], // row 3  ← NW approach     | Eye-Tyrant (3,7) | NE approach
  [1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 1], // row 4
  [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1], // row 5  ← North cross corridor (patrol south edge)
  [1, 0, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1], // row 6
  [1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1], // row 7  ← Mid-maze hall
  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1], // row 8
  [1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1], // row 9
  [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1], // row 10 ← South cross corridor
  [1, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1], // row 11 ← SW approach     | Entry hub north  | SE approach
  [1, 0, 1, 1, 1, 1, 0, 2, 0, 1, 1, 1, 1, 0, 1], // row 12 ← SW gate (12,1)  | Spawn (12,7)     | SE gate (12,13)
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1], // row 13 ← SW chest (13,1) |                  | SE chest (13,13)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 14
];
