// Level 4 – The Forgotten Vault  (28 rows × 38 cols)
//
// ── Existing rooms (positions unchanged) ──────────────────────────────────────
// Entry room    rows 12–15, cols 6–14   player spawn at row 15, col 10
// N-passage     rows 6–11,  col 10      single-cell corridor; trap at row 7
// Vault room    rows 1–5,   cols 6–14   4 hellspawn patrol here
// W-passage     row 4,      cols 0–5    connects vault to lizard den junction
// Lizard den    rows 3–5,   cols 0–3    junction — connects west to south wing
// Demon alcove  rows 5–7,   cols 18–19  decoration area (dark tile at col 18)
// East room     rows 3–5,   cols 21–23  mid-point between passages
//
// ── New wings ─────────────────────────────────────────────────────────────────
// W-connector   rows 6–16,  col 1       narrow corridor south from lizard den
// West boss rm  rows 17–25, cols 0–10   Lizard Man lair (11 × 9 = 99 cells)
// E-connector   row 4,      cols 24–27  corridor east from east room to boss rm
// East boss rm  rows 1–9,   cols 28–32  Demon Ogre lair (5 × 9 = 45 cells)
//
// ── Demon-blood cauldron (mirrors L2/L3) ──────────────────────────────────────
// Off the SOUTH wall of the Demon Ogre room an alcove is recessed (indented) into
//   the wall: row 10, cols 29–31. Two torches flank an interactive cauldron there.
//   Feeding it 4 Ancient Demon Blood opens the rear-wall grid at (11,30), revealing
//   a south passage (col 30, rows 12–13) into a reward room (rows 14–16, cols 29–31)
//   that holds a weapon rack. Passage + room are pre-carved as floor but sealed:
//   (11,30) stays a wall until the cauldron is fed (level4CauldronWallOpened flips
//   it — objects.js). The alcove recess walls take a distinct demon-wall-alcove; the
//   passage + room reuse the level's demon-wall.webp / black-stone2.webp set.
//
// cols:  0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37
export const level4Map = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row  0
  [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  1  vault north + east boss rm
  [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  2  vault + east boss rm
  [0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  3  lizard den + vault + east room + east boss rm
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  4  full passage row — vault + east passage + e-connector + east boss rm
  [0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1,11, 0, 1, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  5  lizard den + vault + demon alcove (dark tile col 18) + east boss rm
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  6  w-connector col 1 + n-passage col 10 + demon alcove + east boss rm
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  7  w-connector + passage (trap here) + demon alcove + east boss rm
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  8  w-connector + passage + east boss rm
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1], // row  9  w-connector + passage + east boss rm (last row)
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1], // row 10  w-connector + passage + cauldron alcove (cols 29-31)
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 11  w-connector + passage
  [1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1], // row 12  w-connector + entry room + cauldron passage (col 30)
  [1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1], // row 13  w-connector + entry room + cauldron passage (col 30)
  [1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1], // row 14  w-connector + entry room + cauldron reward room (cols 29-31)
  [1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1], // row 15  w-connector + entry room (player start col 10) + reward room (cols 29-31)
  [1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1], // row 16  w-connector continues south + reward room (cols 29-31)
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 17  west boss room opens (cols 0–10)
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 18  west boss room
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 19  west boss room
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 20  west boss room
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 21  west boss room (lizard man centre)
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 22  west boss room
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 23  west boss room
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 24  west boss room
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 25  west boss room (south row)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 26  south wall
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // row 27  south boundary
];

// ── Level 4 Expansion Wings (44×54, 844 walkable tiles) ──────────────────────
// Keeps all existing set-pieces at their exact coordinates (Entry + Otter NPC,
// Vault, Lizard Man lair, Demon Ogre lair, Demon-Blood Cauldron at (10,30) +
// sealed wall (11,30) + reward room) and carves Central-South Demonic Catacombs
// and a Far-East Obsidian Citadel.
{
  const TARGET_ROWS = 44;
  const TARGET_COLS = 54;
  for (let r = 0; r < level4Map.length; r++) {
    while (level4Map[r].length < TARGET_COLS) level4Map[r].push(1);
  }
  while (level4Map.length < TARGET_ROWS) level4Map.push(Array(TARGET_COLS).fill(1));

  const carveRect = (r1, c1, r2, c2, val = 0) => {
    for (let r = r1; r <= r2; r++)
      for (let c = c1; c <= c2; c++)
        level4Map[r][c] = val;
  };

  // 1. Central-South Demonic Catacombs
  carveRect(14, 15, 14, 19, 0); // Entry room east doorway
  carveRect(8, 19, 13, 19, 0);  // Connect north to Demon Alcove
  carveRect(12, 20, 16, 25, 0); level4Map[14][21] = 1; level4Map[14][24] = 1; // Obsidian Antechamber
  carveRect(17, 22, 35, 22, 0); // Central spine
  carveRect(19, 14, 35, 14, 0); // Inner-west spine
  carveRect(19, 15, 24, 20, 0); level4Map[21][17] = 1; level4Map[21][19] = 1; level4Map[21][21] = 0; // Torture Hall
  carveRect(20, 25, 25, 32, 0); level4Map[22][27] = 1; level4Map[22][30] = 1; carveRect(22, 23, 22, 24, 0); // Demon Ossuary
  carveRect(28, 25, 33, 33, 0); level4Map[30][27] = 1; level4Map[30][31] = 1; carveRect(26, 29, 27, 29, 0); level4Map[34][29] = 0; // SE Ritual Hall
  carveRect(35, 6, 35, 48, 0); // Grand Southern Spine
  carveRect(29, 6, 33, 11, 0); level4Map[31][8] = 1; level4Map[31][10] = 1; level4Map[34][8] = 0; // SW Obsidian Vault
  // South-Central Guarded Vault (5 spiked heads at row 39, cols 16..20, chest at (41,18))
  carveRect(37, 16, 41, 20, 0); level4Map[36][18] = 0;

  // 2. Far-East Obsidian Citadel
  carveRect(22, 33, 22, 39, 0); // Connect from Demon Ossuary east
  carveRect(8, 40, 35, 40, 0);  // Far-East inner spine
  carveRect(12, 48, 35, 48, 0); // Far-East outer spine
  carveRect(2, 37, 7, 45, 0); level4Map[4][39] = 1; level4Map[4][43] = 1; // NE Obsidian Sanctum
  carveRect(2, 47, 7, 51, 0); level4Map[5][46] = 0; // Far-NE Chamber
  carveRect(13, 42, 18, 46, 0); level4Map[15][41] = 0; level4Map[15][47] = 0; // East Pillared Hall
  carveRect(21, 49, 26, 52, 0); // Far-East Crypt
  carveRect(37, 38, 41, 46, 0); level4Map[39][40] = 1; level4Map[39][44] = 1; level4Map[36][42] = 0; // Deep SE Obsidian Vault
}
