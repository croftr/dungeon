// Level 2 – The Deep Passage (43 rows × 40 cols)
// Shifted by +10 columns on the left to accommodate the new passage and room.
//
// Revised Passage and Room:
// Starts at row 4, col 13 (old col 3). Heads west (cols 12, 11, 10, 9) then opens
// up into a new room at rows 3-5, cols 6-8.
// The room is divided by a portcullis at col 7, row 4 and separating walls at col 7, rows 3 & 5.
//
// Start (2) at row 1, col 12 (portal entrance)
// Passage: row 1 → Room A (rows 3-5, cols 13-18) → east corridor (row 4, cols 19-23)
//          → Room B (rows 7-9, cols 19-24) → east corridor (row 8, cols 25-29)
//          → Crow Wizard room (rows 7-9, cols 30-35)
//          → Room B → south corridor (col 21, row 10)
//          → Room C (rows 11-13, cols 15-21) → south passage (col 17, row 14)
// ICE GAUNTLET: Ice Mushroom room (cols 12-14, rows 7-9) → south ice passage (col 13, rows 10-13)
//               → reward room (cols 12-14, row 14): chest (100 gold + Balance Pendant) + ice mushroom
// EXISTING (shifted +15 from original, and +10 from column expansion):
// Main room cols 13-18, rows 16-20. Passage at col 17, rows 21-28.
// WEST ANNEX off the treeman main room: a passage runs west from the room (row 18,
//   cols 10-12) into a small room (rows 17-19, cols 6-9). At its west end is a 3x2
//   alcove (rows 17-19, cols 4-5) whose walls take the wood-demon-wall texture and
//   which holds 2 torches flanking a cauldron in front of the central grid — see
//   spawnLevel2Objects.
// HIDDEN PASSAGE: placing 3 Ancient Tree Sap in the cauldron opens the CENTRE grid
//   of the alcove's 3-wide rear/west wall at (18,3). A short connector jogs west then
//   north (col 2, rows 16-18 → col 3, rows 11-16) into a small chest room (rows 8-10,
//   cols 2-4). The connector and room are pre-carved as floor but sealed: (18,3) stays
//   a wall until the cauldron is fed (level2CauldronWallOpened flips it — objects.js).
// Giant room: NE corner — enter via portcullis on east wall of main room (col 19, row 30),
//   east passage (row 30, cols 20–28), turns north (col 28, rows 20–29),
//   opens into a large room (rows 17–19, cols 23–34).
// Bone key required to open the portcullis (keyhole on the west face of the portcullis).
//
// PIT BACK-PASSAGE (rows 36-40): after the party drops through the hole they land at
//   (row 37, col 13) facing south toward the Aqua Man + stairs. The old dead-end wall
//   behind them (north) is now opened into a long corridor running east along row 36
//   (cols 13-32). Two stubs branch south (cols 23 & 30) into small 3x3 chest rooms:
//     Room A: rows 38-40, cols 22-24   Room B: rows 38-40, cols 29-31
//   Each room holds one (currently empty) chest — see spawnLevel2Objects in objects.js.
export const level2Map = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 0
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 1  ← entry portal col 12; corridor to col 17; crow room annex (cols 32-36)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 2  ← corridor south; crow room annex (cols 32-36)
  [1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 3  ← Room A north (treekin, cols 13-18); new room cols 3-5 & 7-9 with separator wall at col 6; crow room annex south (cols 32-36)
  [1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 4  ← Room A + east corridor (cols 13-23); new room cols 3-5 & 7-9 + west corridor cols 10-12; crow annex corridor col 34
  [1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 5  ← Room A south + col 23 continues; new room cols 3-5 & 7-9 with separator wall at col 6; crow annex corridor col 34
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0], // row 6  ← col 23 corridor south; crow annex corridor col 34 (doorway)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0], // row 7  ← Room B (iceman, cols 19-24); mushroom room cols 12-14; crow room cols 30-35
  [1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 9, 9, 9, 9, 0, 0, 9, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // row 8  ← hidden chest room (cols 2-4); Room B + ice floor at cols 21-22 (centre); west corridor cols 15-18 (ice floor); east corridor cols 25-29; crow room cols 30-35
  [1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0], // row 9  ← hidden chest room (cols 2-4); Room B; mushroom room cols 12-14; crow room cols 30-35
  [1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 9, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0], // row 10 ← hidden chest room (cols 2-4); col 21 corridor south; ice passage col 13 (step 1)
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 9, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 11 ← hidden passage (col 3); Room C (orc warriors, cols 15-21); ice passage col 13 (step 2)
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 9, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 12 ← hidden passage (col 3); Room C; ice passage col 13 (step 3)
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 9, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 13 ← hidden passage (col 3); Room C south (chest here); ice passage col 13 (step 4)
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 14 ← hidden passage (col 3); passage south to treeman area (col 17); ice gauntlet reward room (cols 12-14)
  [1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 15 ← hidden passage (col 3); bridge (was old row 0, col 7 opened)
  [1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 16 ← hidden passage jog (cols 2-3); main room entry (was old row 1, col 7 changed 2→0)
  [1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 17 ← hidden passage jog (col 2); demon alcove (cols 4-5; col 3 is solid back wall) + west small room (cols 6-9); giant room
  [1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 18 ← hidden passage jog (col 2); cauldron door opens at (18,3); west passage (cols 10-12) into small room (cols 4-9); giant room
  [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 19 ← demon alcove south (cols 4-5) + west small room south (cols 6-9); giant room south edge
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 20 ← north passage at col 28
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 21 ← north passage
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 22 ← north passage (treeman patrols up to here)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 4, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 23 ← bronze-key portcullis col 17; north passage col 28
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 24 ← north passage
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 25 ← north passage
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 26 ← north passage
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 27 ← north passage
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 28 ← north passage; NPC room north edge at col 15
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 29 ← north passage; main room top
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 30 ← bone-key portcullis col 19; east passage cols 20-28
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 31
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 32 ← demon portcullis col 12; hole at col 33
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 33
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 34
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 35
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 36 ← NEW back-passage spine: opens behind the pit landing (col 13) and runs east to col 32
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 37 ← pit arrival (col 13); branch stubs south to chest rooms at col 23 & col 30
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 38 ← chest room A (cols 22-24) & chest room B (cols 29-31), north edge
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 13, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 39 ← water floor where aqua man stands at foot of stairs; chest rooms A & B middle
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 40 ← chest rooms A & B back edge (chests sit here)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 41 ← stairs at col 13
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 7, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 42 ← black wall behind stairs
];

// The crow region now lives in its own on-demand level (the Crow Realm). Wall
// it off here so it doesn't render or appear on the Level 2 map / minimap. The
// single entry alcove (row 8, col 25) stays open — that's where the mist portal
// into the realm sits.
import { CROW_FLOOR_CELLS, CROW_ENTRY } from '../crow-realm/map.js';
for (const [r, c] of CROW_FLOOR_CELLS) {
  if (r === CROW_ENTRY.row && c === 25) continue; // keep the mist alcove walkable
  if (r >= 0 && r < level2Map.length && c >= 0 && c < level2Map[r].length) {
    level2Map[r][c] = 1;
  }
}

// ── East Chasm Bridge ───────────────────────────────────────────────────────
// A thin passage leads east out of the Room C (orc) east edge at (row 12, col 21)
// onto a narrow open-air bridge spanning a black chasm. The bridge cells render a
// floor (with a custom texture, applied in applyLevel2Textures) but no walls or
// ceiling; the surrounding void renders nothing at all. Stepping off the bridge
// onto the void is lethal — the whole party falls to its death (moved() handler
// in main.js). The far side is an empty room. Carved AFTER the crow walling above
// so these cells win. Cell ids mirror map.js: 0 = floor, 14 = chasm, 15 = bridge.
{
  const FLOOR = 0, CHASM = 14, BRIDGE = 15;
  // Thin enclosed passage out of Room C (row 12, cols 22-24).
  for (let c = 22; c <= 24; c++) level2Map[12][c] = FLOOR;
  // Open-air bridge (row 12, cols 25-30).
  for (let c = 25; c <= 30; c++) level2Map[12][c] = BRIDGE;
  // Chasm void flanking the bridge (rows 10-15, cols 25-30, skipping the bridge row).
  for (let r = 10; r <= 15; r++) {
    if (r === 12) continue;
    for (let c = 25; c <= 30; c++) level2Map[r][c] = CHASM;
  }
  // Door into the far room (row 12, col 31), then the empty room (rows 10-14, cols 32-36).
  level2Map[12][31] = FLOOR;
  for (let r = 10; r <= 14; r++) {
    for (let c = 32; c <= 36; c++) level2Map[r][c] = FLOOR;
  }
}

// ── Level 2 Expansion Wings (Option A — 50×58, ~839 walkable tiles) ──────────
// Adds 5 quiet filler wings into unused perimeter/interior space while keeping
// all existing Level 2 set-pieces, cutscenes, texture zones, chasm bridge,
// cauldron wall, and Crow Realm mist portal at their exact coordinates.
{
  const COLS = level2Map[0].length;
  while (level2Map.length < 50) level2Map.push(Array(COLS).fill(1));

  const carveRect = (r1, c1, r2, c2, val = 0) => {
    for (let r = r1; r <= r2; r++)
      for (let c = c1; c <= c2; c++)
        level2Map[r][c] = val;
  };

  // Wing 5: Entry / Room A quiet side antechamber (rows 1-2, cols 20-23)
  carveRect(1, 20, 2, 23, 0);
  level2Map[3][21] = 0;

  // Wing 1: North-East Crypt Wing (branches east off row 4, col 23)
  carveRect(4, 24, 4, 40, 0);
  carveRect(1, 26, 2, 30, 0); level2Map[3][28] = 0;
  carveRect(1, 34, 2, 39, 0); level2Map[3][36] = 0;
  carveRect(1, 41, 5, 45, 0);

  // Wing 2: Far-East Deep Halls (branches east off East Chasm Far Room at row 12, col 36)
  carveRect(12, 37, 12, 41, 0);
  carveRect(10, 42, 14, 48, 0);
  level2Map[12][44] = 1; level2Map[12][46] = 1; // pillars
  carveRect(15, 45, 27, 45, 0);
  carveRect(17, 47, 20, 52, 0); level2Map[18][46] = 0;
  carveRect(18, 39, 21, 43, 0); level2Map[19][44] = 0;
  carveRect(24, 47, 28, 53, 0); level2Map[26][46] = 0;
  carveRect(27, 40, 29, 44, 0);

  // Wing 3: West-Mid Vaults (branches west off Treeman->Demon spine at row 25, col 16)
  carveRect(25, 7, 25, 16, 0);
  carveRect(21, 6, 23, 11, 0); level2Map[24][8] = 0;
  carveRect(23, 2, 28, 6, 0); level2Map[25][4] = 1; // pillar
  carveRect(29, 4, 33, 4, 0);
  carveRect(31, 5, 34, 9, 0);

  // Wing 4: Pit Undercroft Extension (extends Pit Back-Passage east from row 36, col 32)
  carveRect(36, 33, 36, 48, 0);
  carveRect(38, 35, 41, 40, 0); level2Map[37][37] = 0;
  carveRect(38, 45, 42, 51, 0); level2Map[37][48] = 0; level2Map[40][48] = 1; // pillar
  carveRect(37, 42, 45, 42, 0);
  carveRect(44, 34, 47, 40, 0); level2Map[45][41] = 0;
  carveRect(44, 44, 47, 50, 0); level2Map[45][43] = 0;
}
