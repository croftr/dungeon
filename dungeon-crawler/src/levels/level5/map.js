// Level 5 – Hall of Heroes (30 rows × 30 cols)
// Central hall: rows 8–16, cols 8–17 (10 wide, 9 tall) — UNCHANGED coordinates
// START at (12, 12) (entry spawn at 15, 12 facing North; return hero-door at 16, 12)
// 8 short passages, each blocked by a portcullis (4):
//   North A: col 10, portcullis row 7, passage rows 5-6
//   North B: col 15, portcullis row 7, passage rows 5-6
//   South A: col 10, portcullis row 17, passage rows 18-19
//   South B: col 15, portcullis row 17, passage rows 18-19
//   West  A: row 10, portcullis col 7,  passage cols 5-6
//   West  B: row 14, portcullis col 7,  passage cols 5-6
//   East  A: row 10, portcullis col 18, passage cols 19-20
//   East  B: row 14, portcullis col 18, passage cols 19-20
//
// Webbed Outer Passages & Expanded Labyrinth (spider-infested corridors):
//   Hall connectors:
//     North-Center: col 12, rows 3–7 → North Gallery (row 2)
//     West-Center:  row 12, cols 3–7 → West Gallery  (col 2)
//     East-Center:  row 12, cols 18–21 → East Gallery (col 22)
//   Inner Webbed Ring:
//     North Gallery: row 2,  cols 2–27 (extends into Far-East Wing)
//     South Gallery: row 21, cols 2–27 (extends into Far-East Wing)
//     West  Gallery: col 2,  rows 2–27 (extends into Far-South Wing)
//     East  Gallery: col 22, rows 2–27 (extends into Far-South Wing)
//   Far-East Webbed Wing (cols 23–27):
//     Outer East Spine: col 27, rows 2–27
//     Cross-corridors at rows 2, 8, 16, 21, 27
//     East Brood Chamber: rows 11–13, cols 25–27
//   Far-South Webbed Wing (rows 22–27):
//     Outer South Spine: row 27, cols 2–27
//     Cross-corridors at cols 2, 9, 17, 22, 27
//     South Nest Chamber: rows 24–26, cols 12–14 (connected at row 21 & 27, col 13)
//   NW Brood Nook: row 1, cols 2–3
export const level5Map = [
  //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 0
  [1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 1  ← NW Brood Nook (cols 2-3)
  [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1], // 2  ← North Gallery (cols 2-27)
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 3  ← W/E/Outer-E + N-Center
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 4
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 5  ← N alcoves + N-Center
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 6
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 4, 1, 0, 1, 1, 4, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 7  ← N portcullis + N-Center archway
  [1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1], // 8  ← hall north + NE cross (cols 22-27)
  [1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 9
  [1, 1, 0, 1, 1, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 10 ← W-A / E-A portcullis
  [1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1], // 11 ← East Brood Chamber (25-27)
  [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1], // 12 ← W-Center + START + E-Center + Brood Ch
  [1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1], // 13 ← East Brood Chamber (25-27)
  [1, 1, 0, 1, 1, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 14 ← W-B / E-B portcullis
  [1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 15
  [1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1], // 16 ← hall south + SE cross (cols 22-27)
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 4, 1, 1, 1, 1, 4, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 17 ← S portcullis
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 18 ← S alcoves
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 19 ← S alcoves
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 20
  [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1], // 21 ← South Gallery (cols 2-27)
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 22 ← S wing connectors (cols 2,9,13,17,22,27)
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 23
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 24 ← South Nest Chamber (cols 12-14)
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 25 ← South Nest Chamber (cols 12-14)
  [1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1], // 26 ← South Nest Chamber (cols 12-14)
  [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1], // 27 ← Outer South Spine (cols 2-27)
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 28
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // 29
];
