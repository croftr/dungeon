import { dungeonMap, ROWS, COLS } from './map.js';
import { player, FACING_ANGLES, FACING_NAMES } from './player.js';
import { revealAround, getExploredSet } from './explored.js';
import { getMinimapMarkers } from './minimap-markers.js';
import { getMapNotesForLevel, getMapNote, setMapNote, deleteMapNote } from './map-notes.js';

// ─────────────────────────────────────────────
//  MINIMAP  (2D canvas overlay — hand-inked dungeon map + fog of war)
// ─────────────────────────────────────────────
const CELL_COLORS = {
  2: 'rgba(92, 138, 86, 0.58)',   // start (muted moss ink)
  3: 'rgba(168, 76, 66, 0.65)',   // exit (aged crimson/rust)
  4: 'rgba(110, 96, 82, 0.50)',   // portcullis (dark iron)
  5: 'rgba(0, 0, 0, 0)',          // hole (transparent)
  6: 'rgba(148, 124, 86, 0.62)',  // stairs (warm ochre)
  8: 'rgba(204, 72, 34, 0.72)',   // lava (smoldering ember)
  9: 'rgba(120, 168, 198, 0.55)', // ice (pale frost ink)
  10: 'rgba(218, 194, 118, 0.55)', // holy (warm gold wash)
  11: 'rgba(72, 54, 86, 0.60)',   // dark (shadow violet wash)
  12: 'rgba(140, 178, 224, 0.55)', // lightning (storm ink)
  13: 'rgba(64, 112, 132, 0.58)', // water (deep slate teal)
  14: 'rgba(0, 0, 0, 0)',         // chasm void (transparent)
  15: 'rgba(154, 118, 72, 0.72)', // bridge (weathered timber)
};

let mmCtx = null;
let MM_CELL = 14;
let canvasCssW = 288;
let canvasCssH = 288;
let canvasDpr = 1;
let zoomLevel = 1.0;
let displaySize = 288;   // normal viewport size (px) — drives the whole wrap width
let vpSize = 288;        // current active viewport size (may differ in fullscreen)
let isFullscreen = false;
let panOffset = { x: 0, y: 0 };

const SIZE_MIN = 160;
const SIZE_MAX = 480;
const SIZE_STEP = 64;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 4.0;
const ZOOM_STEP = 0.25;

// ─────────────────────────────────────────────
//  DETERMINISTIC HASH & RAGGED INK GEOMETRY
// ─────────────────────────────────────────────

/** Fast deterministic hash returning a float in [-1, 1). */
function _hash(a, b, seed = 0) {
  let h = Math.imul(a | 0, 374761393)
    ^ Math.imul(b | 0, 668265263)
    ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) / 2147483648) - 1;
}

/**
 * Deterministic jittered vertex for grid corner (r, c).
 * Shared by both floor polygons and wall outlines so edges stay stitched
 * together while corners look naturally crooked and hand-drawn.
 */
function _corner(r, c, levelSeed) {
  const jitter = MM_CELL * 0.12;
  return {
    x: c * MM_CELL + _hash(r, c, levelSeed + 11) * jitter,
    y: r * MM_CELL + _hash(r, c, levelSeed + 23) * jitter,
  };
}

/**
 * Trace a hand-drawn, slightly ragged ink segment between grid corners
 * (r0, c0) and (r1, c1) with 2 interior wobble points perpendicular to the edge.
 * Optional `overshoot` extends each end slightly past the corner like a quill pen.
 */
function _traceRaggedEdge(ctx, r0, c0, r1, c1, levelSeed, passSeed = 0, overshoot = 0) {
  const p0 = _corner(r0, c0, levelSeed);
  const p1 = _corner(r1, c1, levelSeed);

  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Unit perpendicular
  const nx = -uy;
  const ny = ux;

  const edgeKeyA = (r0 + r1) * 73 + r0 * 7;
  const edgeKeyB = (c0 + c1) * 97 + c0 * 13;

  const sx = p0.x - ux * overshoot;
  const sy = p0.y - uy * overshoot;
  const ex = p1.x + ux * overshoot;
  const ey = p1.y + uy * overshoot;

  const wobbleAmp = MM_CELL * (passSeed === 0 ? 0.085 : 0.11);
  const w1 = _hash(edgeKeyA, edgeKeyB, levelSeed + passSeed * 31 + 101) * wobbleAmp;
  const w2 = _hash(edgeKeyA, edgeKeyB, levelSeed + passSeed * 31 + 211) * wobbleAmp;

  const m1x = p0.x + dx * 0.34 + nx * w1;
  const m1y = p0.y + dy * 0.34 + ny * w1;
  const m2x = p0.x + dx * 0.67 + nx * w2;
  const m2y = p0.y + dy * 0.67 + ny * w2;

  ctx.moveTo(sx, sy);
  ctx.lineTo(m1x, m1y);
  ctx.lineTo(m2x, m2y);
  ctx.lineTo(ex, ey);
}

function _isSolidWall(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return true;
  const cell = dungeonMap[r][c];
  return cell === 1 || cell === 7;
}

// ─────────────────────────────────────────────
//  HAND-INKED POINT-OF-INTEREST MARKERS
// ─────────────────────────────────────────────

function _drawPitMarker(ctx, cx, cy, s) {
  const r = Math.max(2.6, s * 0.36);
  ctx.save();
  // Dark pit abyss
  ctx.fillStyle = 'rgba(6, 4, 3, 0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Warning bone-amber outer rim
  ctx.strokeStyle = 'rgba(226, 152, 92, 0.90)';
  ctx.lineWidth = Math.max(1.0, s * 0.11);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Inner downward spiral/ring
  if (r >= 3.2) {
    ctx.strokeStyle = 'rgba(210, 140, 86, 0.55)';
    ctx.lineWidth = Math.max(0.7, s * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.48, 0.3, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
}

function _drawPortcullisMarker(ctx, cx, cy, s, row, col, isClosed) {
  // Determine corridor orientation: horizontal gate if walls are West & East
  const horizontal = _isSolidWall(row, col - 1) && _isSolidWall(row, col + 1);
  const half = Math.max(3.0, s * 0.42);
  const thick = Math.max(1.1, s * 0.12);

  ctx.save();
  ctx.translate(cx, cy);
  if (!horizontal) ctx.rotate(Math.PI / 2);

  if (isClosed) {
    // Dark backing for readability
    ctx.strokeStyle = 'rgba(10, 6, 3, 0.90)';
    ctx.lineWidth = thick * 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.stroke();

    // Crossbar + 3 iron vertical bars
    ctx.strokeStyle = '#e59a4c';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    const barH = Math.max(2.0, s * 0.24);
    for (const bx of [-half * 0.55, 0, half * 0.55]) {
      ctx.moveTo(bx, -barH);
      ctx.lineTo(bx, barH);
    }
    ctx.stroke();
  } else {
    // Opened portcullis: flanking gateposts with a clear open passage between
    const postW = Math.max(1.5, s * 0.16);
    const postH = Math.max(2.0, s * 0.24);
    ctx.strokeStyle = 'rgba(10, 6, 3, 0.85)';
    ctx.lineWidth = thick * 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half, -postH); ctx.lineTo(-half, postH);
    ctx.moveTo(-half, 0); ctx.lineTo(-half + postW, 0);
    ctx.moveTo(half, -postH); ctx.lineTo(half, postH);
    ctx.moveTo(half, 0); ctx.lineTo(half - postW, 0);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(196, 174, 134, 0.72)';
    ctx.lineWidth = Math.max(0.9, thick * 0.85);
    ctx.beginPath();
    ctx.moveTo(-half, -postH); ctx.lineTo(-half, postH);
    ctx.moveTo(-half, 0); ctx.lineTo(-half + postW, 0);
    ctx.moveTo(half, -postH); ctx.lineTo(half, postH);
    ctx.moveTo(half, 0); ctx.lineTo(half - postW, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function _drawBossPortcullisMarker(ctx, cx, cy, s, row, col, isClosed, isBossDead) {
  const horizontal = _isSolidWall(row, col - 1) && _isSolidWall(row, col + 1);
  const half = Math.max(3.4, s * 0.46);
  const thick = Math.max(1.2, s * 0.13);

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle crimson danger aura while boss is alive
  if (!isBossDead) {
    const auraR = Math.max(4.5, s * 0.58);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, auraR);
    grad.addColorStop(0, 'rgba(215, 38, 28, 0.52)');
    grad.addColorStop(1, 'rgba(215, 38, 28, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gate bars (rotated to corridor orientation)
  ctx.save();
  if (!horizontal) ctx.rotate(Math.PI / 2);
  if (isClosed) {
    ctx.strokeStyle = 'rgba(10, 4, 3, 0.94)';
    ctx.lineWidth = thick * 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    ctx.stroke();

    ctx.strokeStyle = isBossDead ? '#c4ae86' : '#e04232';
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(-half, 0);
    ctx.lineTo(half, 0);
    const barH = Math.max(2.2, s * 0.26);
    for (const bx of [-half * 0.58, 0, half * 0.58]) {
      ctx.moveTo(bx, -barH);
      ctx.lineTo(bx, barH);
    }
    ctx.stroke();
  } else {
    const postW = Math.max(1.6, s * 0.18);
    const postH = Math.max(2.2, s * 0.26);
    ctx.strokeStyle = 'rgba(10, 4, 3, 0.9)';
    ctx.lineWidth = thick * 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half, -postH); ctx.lineTo(-half, postH);
    ctx.moveTo(-half, 0); ctx.lineTo(-half + postW, 0);
    ctx.moveTo(half, -postH); ctx.lineTo(half, postH);
    ctx.moveTo(half, 0); ctx.lineTo(half - postW, 0);
    ctx.stroke();

    ctx.strokeStyle = isBossDead ? 'rgba(196, 174, 134, 0.72)' : '#e65a40';
    ctx.lineWidth = Math.max(1.0, thick * 0.95);
    ctx.beginPath();
    ctx.moveTo(-half, -postH); ctx.lineTo(-half, postH);
    ctx.moveTo(-half, 0); ctx.lineTo(-half + postW, 0);
    ctx.moveTo(half, -postH); ctx.lineTo(half, postH);
    ctx.moveTo(half, 0); ctx.lineTo(half - postW, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Miniature skull emblem at center while boss is alive
  if (!isBossDead) {
    const r = Math.max(2.1, s * 0.24);
    ctx.fillStyle = '#180504';
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f2d9b8';
    ctx.beginPath();
    ctx.arc(0, -r * 0.15, r * 0.82, 0, Math.PI * 2);
    ctx.fill();
    // Jaw
    ctx.fillRect(-r * 0.42, r * 0.25, r * 0.84, r * 0.48);
    // Crimson eye sockets
    ctx.fillStyle = '#b81812';
    const eyeR = Math.max(0.65, r * 0.25);
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.15, eyeR, 0, Math.PI * 2);
    ctx.arc(r * 0.3, -r * 0.15, eyeR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function _drawChestMarker(ctx, cx, cy, s, isEmpty, isPile) {
  const w = Math.max(4.4, s * 0.54);
  const h = Math.max(3.4, s * 0.40);
  const lw = Math.max(0.9, s * 0.09);

  ctx.save();
  if (isPile) {
    // Treasure pile: 3 tiny coins/mound dots when full, faint hollow ring when looted
    const r = Math.max(1.4, s * 0.15);
    const pts = [[-r * 0.9, r * 0.4], [r * 0.9, r * 0.4], [0, -r * 0.7]];
    if (isEmpty) {
      ctx.strokeStyle = 'rgba(155, 138, 112, 0.50)';
      ctx.lineWidth = Math.max(0.8, lw * 0.8);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      for (const [dx, dy] of pts) {
        ctx.fillStyle = '#f5cb5c';
        ctx.strokeStyle = 'rgba(14, 9, 4, 0.92)';
        ctx.lineWidth = Math.max(0.8, lw * 0.85);
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  const x = cx - w / 2;
  const y = cy - h / 2;

  if (isEmpty) {
    // Looted chest: faded open-lid silhouette
    ctx.fillStyle = 'rgba(28, 22, 14, 0.55)';
    ctx.strokeStyle = 'rgba(160, 142, 114, 0.58)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.rect(x, y + h * 0.15, w, h * 0.85);
    ctx.fill();
    ctx.stroke();
    // Tilted open lid
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.15);
    ctx.lineTo(x + w * 0.78, y - h * 0.25);
    ctx.stroke();
  } else {
    // Full chest: bright gold box with dark ink outline, lid seam & clasp
    ctx.fillStyle = '#f5cb5c';
    ctx.strokeStyle = 'rgba(16, 10, 4, 0.95)';
    ctx.lineWidth = lw * 1.15;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();

    // Lid seam & center clasp
    ctx.strokeStyle = 'rgba(58, 34, 10, 0.9)';
    ctx.lineWidth = Math.max(0.7, lw * 0.75);
    ctx.beginPath();
    ctx.moveTo(x, cy - h * 0.08);
    ctx.lineTo(x + w, cy - h * 0.08);
    ctx.stroke();

    ctx.fillStyle = '#fff5cc';
    ctx.fillRect(cx - lw * 0.65, cy - h * 0.16, lw * 1.3, lw * 1.4);
  }
  ctx.restore();
}

function _drawRackMarker(ctx, cx, cy, s, isEmpty) {
  const r = Math.max(2.6, s * 0.34);
  const lw = Math.max(1.0, s * 0.10);
  ctx.save();
  ctx.lineCap = 'round';
  // Upright sword blade + crossguard
  ctx.strokeStyle = 'rgba(12, 8, 4, 0.92)';
  ctx.lineWidth = lw * 2.0;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r * 0.55, cy + r * 0.35);
  ctx.lineTo(cx + r * 0.55, cy + r * 0.35);
  ctx.stroke();

  ctx.strokeStyle = isEmpty ? 'rgba(150, 134, 108, 0.48)' : '#e6d29a';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r * 0.55, cy + r * 0.35);
  ctx.lineTo(cx + r * 0.55, cy + r * 0.35);
  ctx.stroke();
  ctx.restore();
}

function _drawCabinetMarker(ctx, cx, cy, s, isEmpty) {
  const w = Math.max(4.4, s * 0.52);
  const h = Math.max(3.2, s * 0.36);
  const lw = Math.max(0.9, s * 0.09);
  ctx.save();
  // Open book / twin pages
  ctx.fillStyle = isEmpty ? 'rgba(30, 24, 16, 0.45)' : 'rgba(148, 206, 255, 0.85)';
  ctx.strokeStyle = isEmpty ? 'rgba(150, 134, 108, 0.52)' : 'rgba(12, 18, 26, 0.95)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.rect(cx - w / 2, cy - h / 2, w / 2, h);
  ctx.rect(cx, cy - h / 2, w / 2, h);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function _drawDoorMarker(ctx, cx, cy, s) {
  const r = Math.max(2.6, s * 0.32);
  const lw = Math.max(1.0, s * 0.10);
  ctx.save();
  // Arched doorway
  ctx.fillStyle = '#dfa94b';
  ctx.strokeStyle = 'rgba(14, 9, 4, 0.95)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.15, r * 0.78, Math.PI, 0);
  ctx.lineTo(cx + r * 0.78, cy + r * 0.9);
  ctx.lineTo(cx - r * 0.78, cy + r * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Doorknob dot
  ctx.fillStyle = '#2a1808';
  ctx.beginPath();
  ctx.arc(cx + r * 0.32, cy + r * 0.25, Math.max(0.7, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawPortalMarker(ctx, cx, cy, s) {
  const r = Math.max(2.8, s * 0.36);
  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
  grad.addColorStop(0, 'rgba(205, 170, 255, 0.85)');
  grad.addColorStop(0.55, 'rgba(156, 108, 245, 0.45)');
  grad.addColorStop(1, 'rgba(130, 80, 230, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#caa2ff';
  ctx.lineWidth = Math.max(0.9, s * 0.10);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.75, 0.2, Math.PI * 1.7);
  ctx.stroke();

  ctx.fillStyle = '#f2e8ff';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(1.0, r * 0.28), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawCrystalMarker(ctx, cx, cy, s) {
  const r = Math.max(2.8, s * 0.36);
  const lw = Math.max(0.9, s * 0.09);
  ctx.save();
  // Soft healing glow behind the crystal
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.5);
  grad.addColorStop(0, 'rgba(94, 242, 200, 0.55)');
  grad.addColorStop(1, 'rgba(94, 242, 200, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Faceted crystal spire
  ctx.fillStyle = '#5ef2c8';
  ctx.strokeStyle = 'rgba(8, 22, 18, 0.95)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.15);
  ctx.lineTo(cx + r * 0.62, cy - r * 0.15);
  ctx.lineTo(cx + r * 0.42, cy + r * 0.95);
  ctx.lineTo(cx - r * 0.42, cy + r * 0.95);
  ctx.lineTo(cx - r * 0.62, cy - r * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner bright facet glint
  ctx.fillStyle = '#e6fff7';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.78);
  ctx.lineTo(cx + r * 0.24, cy - r * 0.05);
  ctx.lineTo(cx, cy + r * 0.45);
  ctx.lineTo(cx - r * 0.24, cy - r * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function _drawMerchantMarker(ctx, cx, cy, s, shopType) {
  const r = Math.max(2.6, s * 0.33);
  const lw = Math.max(0.95, s * 0.10);
  ctx.save();

  if (shopType === 'weapons') {
    // Crossed blades in warm polished steel-gold
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(12, 8, 4, 0.95)';
    ctx.lineWidth = lw * 2.1;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.85, cy - r * 0.85); ctx.lineTo(cx + r * 0.85, cy + r * 0.85);
    ctx.moveTo(cx + r * 0.85, cy - r * 0.85); ctx.lineTo(cx - r * 0.85, cy + r * 0.85);
    ctx.stroke();

    ctx.strokeStyle = '#ecd58c';
    ctx.lineWidth = lw * 1.05;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.85, cy - r * 0.85); ctx.lineTo(cx + r * 0.85, cy + r * 0.85);
    ctx.moveTo(cx + r * 0.85, cy - r * 0.85); ctx.lineTo(cx - r * 0.85, cy + r * 0.85);
    ctx.stroke();
  } else if (shopType === 'potions') {
    // Ruby-rose healing potion bottle
    ctx.fillStyle = '#f06478';
    ctx.strokeStyle = 'rgba(20, 6, 10, 0.95)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.24, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8c88a';
    ctx.fillRect(cx - r * 0.26, cy - r * 0.95, r * 0.52, r * 0.62);
    ctx.strokeRect(cx - r * 0.26, cy - r * 0.95, r * 0.52, r * 0.62);
    // Bottle glint
    ctx.fillStyle = '#ffdce2';
    ctx.beginPath();
    ctx.arc(cx - r * 0.22, cy + r * 0.1, Math.max(0.7, r * 0.18), 0, Math.PI * 2);
    ctx.fill();
  } else if (shopType === 'stances' || shopType === 'scrolls') {
    // Arcane scroll / tome (golden-violet for stances, sky-blue for scrolls)
    ctx.fillStyle = shopType === 'scrolls' ? '#88c8ff' : '#d49eff';
    ctx.strokeStyle = 'rgba(18, 10, 26, 0.95)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.rect(cx - r * 0.78, cy - r * 0.62, r * 1.56, r * 1.24);
    ctx.fill();
    ctx.stroke();
    // Scroll tie band
    ctx.strokeStyle = '#ffe596';
    ctx.lineWidth = Math.max(0.8, lw * 0.85);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.62);
    ctx.lineTo(cx, cy + r * 0.62);
    ctx.stroke();
  } else if (shopType === 'scrolls') {
    // Sapphire arcane parchment scroll with crimson wax seal
    ctx.fillStyle = '#7bb8ff';
    ctx.strokeStyle = 'rgba(10, 18, 34, 0.95)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.rect(cx - r * 0.78, cy - r * 0.56, r * 1.56, r * 1.12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e04858';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.1, r * 0.28), 0, Math.PI * 2);
    ctx.fill();
  } else if (shopType === 'barnaby') {
    // Warm amber essence gem
    ctx.fillStyle = '#f2a048';
    ctx.strokeStyle = 'rgba(22, 10, 4, 0.95)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.85, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.85, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff0c4';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.8, r * 0.28), 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Generic merchant coin circle
    ctx.fillStyle = '#82d98e';
    ctx.strokeStyle = 'rgba(10, 18, 12, 0.92)';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8ffe8';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.7, r * 0.28), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function _drawNpcMarker(ctx, cx, cy, s) {
  const r = Math.max(2.4, s * 0.28);
  const lw = Math.max(0.9, s * 0.09);
  ctx.save();
  ctx.fillStyle = '#9ee2b2';
  ctx.strokeStyle = 'rgba(10, 18, 12, 0.92)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.1);
  ctx.lineTo(cx + r * 0.95, cy);
  ctx.lineTo(cx, cy + r * 1.1);
  ctx.lineTo(cx - r * 0.95, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function _drawAnvilMarker(ctx, cx, cy, s) {
  const r = Math.max(2.6, s * 0.32);
  const lw = Math.max(0.9, s * 0.09);
  ctx.save();
  ctx.fillStyle = '#e88d4f';
  ctx.strokeStyle = 'rgba(16, 8, 4, 0.95)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.1, cy - r * 0.55);
  ctx.lineTo(cx + r * 1.1, cy - r * 0.55);
  ctx.lineTo(cx + r * 0.55, cy + r * 0.15);
  ctx.lineTo(cx + r * 0.85, cy + r * 0.75);
  ctx.lineTo(cx - r * 0.85, cy + r * 0.75);
  ctx.lineTo(cx - r * 0.55, cy + r * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function _drawAlchemyMarker(ctx, cx, cy, s) {
  const r = Math.max(2.4, s * 0.30);
  const lw = Math.max(0.9, s * 0.09);
  ctx.save();
  ctx.fillStyle = '#62d8b4';
  ctx.strokeStyle = 'rgba(8, 20, 16, 0.95)';
  ctx.lineWidth = lw;
  // Round-bottom flask
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.22, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Flask neck
  ctx.fillRect(cx - r * 0.24, cy - r * 0.95, r * 0.48, r * 0.65);
  ctx.strokeRect(cx - r * 0.24, cy - r * 0.95, r * 0.48, r * 0.65);
  ctx.restore();
}

/**
 * High-visibility sanctuary / base-camp return marker (luminous emerald-and-gold
 * safe-haven beacon with a crisp home/hearth emblem inside) so the way back to
 * Level 0 base camp stands out immediately on the minimap at any zoom level.
 */
function _drawBaseCampMarker(ctx, cx, cy, s) {
  const r = Math.max(5.8, s * 0.54);
  const lw = Math.max(1.2, s * 0.11);

  ctx.save();

  // 1. Wide warm emerald-gold sanctuary beacon halo so it pops from across the map
  const haloR = r * 2.3;
  const halo = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, haloR);
  halo.addColorStop(0, 'rgba(92, 245, 178, 0.68)');
  halo.addColorStop(0.45, 'rgba(255, 214, 102, 0.34)');
  halo.addColorStop(1, 'rgba(64, 210, 148, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Outer luminous beacon ring + 4 cardinal waypoint ticks
  const ringR = r * 1.36;
  ctx.strokeStyle = 'rgba(130, 255, 198, 0.78)';
  ctx.lineWidth = Math.max(0.95, lw * 0.75);
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  const tickIn = ringR * 0.92;
  const tickOut = ringR * 1.24;
  ctx.strokeStyle = 'rgba(255, 232, 148, 0.92)';
  ctx.lineWidth = Math.max(1.0, lw * 0.85);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - tickIn); ctx.lineTo(cx, cy - tickOut);
  ctx.moveTo(cx, cy + tickIn); ctx.lineTo(cx, cy + tickOut);
  ctx.moveTo(cx - tickIn, cy); ctx.lineTo(cx - tickOut, cy);
  ctx.moveTo(cx + tickIn, cy); ctx.lineTo(cx + tickOut, cy);
  ctx.stroke();

  // 3. Bold dark ink backing + sanctuary emerald medallion + bright gold rim
  ctx.fillStyle = 'rgba(6, 16, 11, 0.96)';
  ctx.beginPath();
  ctx.arc(cx, cy, r + lw * 0.95, 0, Math.PI * 2);
  ctx.fill();

  const medGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
  medGrad.addColorStop(0, '#3be096');
  medGrad.addColorStop(0.65, '#199962');
  medGrad.addColorStop(1, '#0d5e3b');
  ctx.fillStyle = medGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffe27a';
  ctx.lineWidth = Math.max(1.25, lw * 1.05);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // 4. Crisp ivory-gold sanctuary home / camp silhouette inside the medallion
  const hs = r * 0.64;
  ctx.fillStyle = '#fff8dc';
  ctx.strokeStyle = 'rgba(8, 22, 14, 0.92)';
  ctx.lineWidth = Math.max(0.8, lw * 0.65);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // Pitched roof peak + eaves + house walls
  ctx.moveTo(cx, cy - hs * 0.98);
  ctx.lineTo(cx + hs * 0.96, cy - hs * 0.06);
  ctx.lineTo(cx + hs * 0.66, cy - hs * 0.06);
  ctx.lineTo(cx + hs * 0.66, cy + hs * 0.84);
  ctx.lineTo(cx - hs * 0.66, cy + hs * 0.84);
  ctx.lineTo(cx - hs * 0.66, cy - hs * 0.06);
  ctx.lineTo(cx - hs * 0.96, cy - hs * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm hearth doorway arch inside the house
  ctx.fillStyle = '#e88b28';
  ctx.beginPath();
  ctx.arc(cx, cy + hs * 0.34, hs * 0.24, Math.PI, 0);
  ctx.lineTo(cx + hs * 0.24, cy + hs * 0.82);
  ctx.lineTo(cx - hs * 0.24, cy + hs * 0.82);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Distinct player-placed note / marker pin (vivid crimson wax-seal teardrop
 * so user notes stand out unmistakably from all dungeon-generated markers).
 */
function _drawPlayerNoteMarker(ctx, cx, cy, s, icon = 'note') {
  const r = Math.max(3.4, s * 0.36);
  const lw = Math.max(1.1, s * 0.10);
  const headY = cy - r * 0.35;
  const tipY = cy + r * 0.92;

  ctx.save();

  // Subtle crimson glow halo so notes pop even in compact minimap view
  const halo = ctx.createRadialGradient(cx, headY, r * 0.3, cx, headY, r * 1.65);
  halo.addColorStop(0, 'rgba(255, 76, 108, 0.42)');
  halo.addColorStop(1, 'rgba(255, 76, 108, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, headY, r * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // Teardrop map-pin silhouette
  ctx.fillStyle = '#ff4866';
  ctx.strokeStyle = 'rgba(22, 4, 8, 0.96)';
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, headY, r * 0.78, Math.PI * 0.82, Math.PI * 0.18, false);
  ctx.lineTo(cx, tipY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner symbol distinguishing pin types
  ctx.fillStyle = '#fff3d6';
  ctx.strokeStyle = '#fff3d6';
  if (icon === 'danger') {
    // Exclamation mark
    ctx.lineWidth = Math.max(1.0, r * 0.24);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, headY - r * 0.36);
    ctx.lineTo(cx, headY + r * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, headY + r * 0.34, Math.max(0.7, r * 0.13), 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'star') {
    // 4-point star
    const sr = r * 0.45;
    ctx.beginPath();
    ctx.moveTo(cx, headY - sr);
    ctx.lineTo(cx + sr * 0.32, headY - sr * 0.32);
    ctx.lineTo(cx + sr, headY);
    ctx.lineTo(cx + sr * 0.32, headY + sr * 0.32);
    ctx.lineTo(cx, headY + sr);
    ctx.lineTo(cx - sr * 0.32, headY + sr * 0.32);
    ctx.lineTo(cx - sr, headY);
    ctx.lineTo(cx - sr * 0.32, headY - sr * 0.32);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'key') {
    // Small key ring + bit
    ctx.lineWidth = Math.max(0.9, r * 0.2);
    ctx.beginPath();
    ctx.arc(cx, headY - r * 0.18, r * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, headY + r * 0.04);
    ctx.lineTo(cx, headY + r * 0.44);
    ctx.lineTo(cx + r * 0.22, headY + r * 0.44);
    ctx.stroke();
  } else {
    // Crisp ivory pin center dot
    ctx.beginPath();
    ctx.arc(cx, headY, Math.max(1.1, r * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Drive sizing through a CSS custom property on the wrap. The wrap's CSS pins
// its width to --mm-size and the status bar above naturally stretches to the
// same width; the viewport inside is width:100% + aspect-ratio:1/1 so it stays
// perfectly square no matter what.
function _setViewport(size) {
  vpSize = size;
  const wrap = document.getElementById('minimap-wrap');
  if (wrap) wrap.style.setProperty('--mm-size', size + 'px');
}

function _updateCellSize() {
  const canvas = document.getElementById('minimap');
  if (!canvas) return;
  const baseCell = vpSize / Math.max(ROWS, COLS);
  MM_CELL = Math.max(2, baseCell * zoomLevel);
  canvasCssW = Math.round(COLS * MM_CELL);
  canvasCssH = Math.round(ROWS * MM_CELL);
  canvasDpr = Math.min(window.devicePixelRatio || 1, 2);

  const backingW = Math.round(canvasCssW * canvasDpr);
  const backingH = Math.round(canvasCssH * canvasDpr);
  if (canvas.width !== backingW) canvas.width = backingW;
  if (canvas.height !== backingH) canvas.height = backingH;
  canvas.style.width = canvasCssW + 'px';
  canvas.style.height = canvasCssH + 'px';
}

// Position canvas inside viewport: player-centered (or map-centered when smaller) + pan offset.
// Panning works at EVERY zoom level, clamped so the map can never be dragged completely off-screen.
function _centerCanvas() {
  const canvas = document.getElementById('minimap');
  const vp = document.getElementById('mm-viewport');
  if (!canvas || !vp) return;

  const px = player.gridCol * MM_CELL + MM_CELL / 2;
  const py = player.gridRow * MM_CELL + MM_CELL / 2;

  const baseX = canvasCssW <= vpSize ? (vpSize - canvasCssW) / 2 : (vpSize / 2 - px);
  const baseY = canvasCssH <= vpSize ? (vpSize - canvasCssH) / 2 : (vpSize / 2 - py);

  const padX = Math.min(vpSize * 0.25, 64);
  const padY = Math.min(vpSize * 0.25, 64);
  const minLeft = canvasCssW <= vpSize
    ? Math.min(canvasCssW * 0.35, vpSize * 0.35) - canvasCssW
    : vpSize - canvasCssW - padX;
  const maxLeft = canvasCssW <= vpSize
    ? vpSize - Math.min(canvasCssW * 0.35, vpSize * 0.35)
    : padX;

  const minTop = canvasCssH <= vpSize
    ? Math.min(canvasCssH * 0.35, vpSize * 0.35) - canvasCssH
    : vpSize - canvasCssH - padY;
  const maxTop = canvasCssH <= vpSize
    ? vpSize - Math.min(canvasCssH * 0.35, vpSize * 0.35)
    : padY;

  const left = Math.max(minLeft, Math.min(maxLeft, baseX + panOffset.x));
  const top  = Math.max(minTop,  Math.min(maxTop,  baseY + panOffset.y));

  // Keep panOffset clamped in sync so dragging back from an edge responds immediately
  panOffset.x = left - baseX;
  panOffset.y = top - baseY;

  canvas.style.left = left + 'px';
  canvas.style.top = top + 'px';
}

export function initMinimap() {
  const canvas = document.getElementById('minimap');
  _setViewport(displaySize);
  _updateCellSize();
  mmCtx = canvas.getContext('2d');

  document.getElementById('mm-zoom-in')?.addEventListener('click', () => changeZoom(ZOOM_STEP));
  document.getElementById('mm-zoom-out')?.addEventListener('click', () => changeZoom(-ZOOM_STEP));
  document.getElementById('mm-size-up')?.addEventListener('click', () => changeSize(SIZE_STEP));
  document.getElementById('mm-size-down')?.addEventListener('click', () => changeSize(-SIZE_STEP));
  document.getElementById('mm-fullscreen')?.addEventListener('click', () => toggleFullscreen());
  document.getElementById('mm-icon-toggle')?.addEventListener('click', () => toggleMinimap());
  document.getElementById('minimap-btn')?.addEventListener('click', () => toggleMinimap());

  _initPanDrag();
  _initWheelZoom();
  _initNoteUI();
}

function _initWheelZoom() {
  const wrap = document.getElementById('minimap-wrap');
  const vp = document.getElementById('mm-viewport');
  if (!wrap || !vp) return;

  window.addEventListener('wheel', (e) => {
    if (e.deltaY === 0) return;
    if (wrap.classList.contains('hud-hidden')) return;

    if (isFullscreen) {
      if (e.target?.closest?.('#mm-note-editor')) return;
      e.preventDefault();
      changeZoom(e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
    } else if (vp.contains(e.target)) {
      e.preventDefault();
      changeZoom(e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP);
    }
  }, { passive: false });
}

// ─────────────────────────────────────────────
//  PLAYER MAP NOTES UI  (expanded/fullscreen mode only)
// ─────────────────────────────────────────────
const NOTE_ICON_OPTIONS = [
  { id: 'note',   label: 'Pin',    glyph: '●' },
  { id: 'star',   label: 'Star',   glyph: '★' },
  { id: 'danger', label: 'Danger', glyph: '!' },
  { id: 'key',    label: 'Key',    glyph: '⚷' },
];

let _noteEditorOpen = false;
let _noteEditorCell = null; // { level, row, col }
let _noteEditorIcon = 'note';

function _initNoteUI() {
  const wrap = document.getElementById('minimap-wrap');
  if (!wrap) return;

  // Fullscreen-only subtle instruction strip
  if (!document.getElementById('mm-note-hint')) {
    const hint = document.createElement('div');
    hint.id = 'mm-note-hint';
    hint.textContent = 'Click map to add or edit notes · Hover pins to read';
    wrap.appendChild(hint);
  }

  // Hover tooltip (expanded mode only)
  if (!document.getElementById('mm-note-tooltip')) {
    const tip = document.createElement('div');
    tip.id = 'mm-note-tooltip';
    wrap.appendChild(tip);
  }

  // Note editor popover (expanded mode only)
  if (!document.getElementById('mm-note-editor')) {
    const ed = document.createElement('div');
    ed.id = 'mm-note-editor';
    ed.innerHTML = `
      <div class="mm-ne-header">
        <span class="mm-ne-title" id="mm-ne-title">Map Note</span>
        <button type="button" class="mm-ne-close" id="mm-ne-close" title="Cancel">✕</button>
      </div>
      <div class="mm-ne-icons" id="mm-ne-icons">
        ${NOTE_ICON_OPTIONS.map(o =>
          `<button type="button" class="mm-ne-icon-btn" data-icon="${o.id}" title="${o.label}">${o.glyph}<span>${o.label}</span></button>`
        ).join('')}
      </div>
      <textarea id="mm-ne-input" maxlength="140" rows="3" placeholder="Write a dungeon note…"></textarea>
      <div class="mm-ne-actions">
        <button type="button" class="mm-ne-btn mm-ne-delete" id="mm-ne-delete">Delete</button>
        <div class="mm-ne-actions-right">
          <button type="button" class="mm-ne-btn mm-ne-cancel" id="mm-ne-cancel">Cancel</button>
          <button type="button" class="mm-ne-btn mm-ne-save" id="mm-ne-save">Save</button>
        </div>
      </div>
    `;
    wrap.appendChild(ed);

    // Prevent clicks/keys inside the editor from dragging the map or moving the party
    ed.addEventListener('mousedown', (e) => e.stopPropagation());
    ed.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        _closeNoteEditor();
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        _saveNoteEditor();
      }
    });

    ed.querySelector('#mm-ne-icons')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.mm-ne-icon-btn');
      if (!btn) return;
      _noteEditorIcon = btn.dataset.icon || 'note';
      _syncNoteIconButtons();
    });

    ed.querySelector('#mm-ne-close')?.addEventListener('click', _closeNoteEditor);
    ed.querySelector('#mm-ne-cancel')?.addEventListener('click', _closeNoteEditor);
    ed.querySelector('#mm-ne-save')?.addEventListener('click', _saveNoteEditor);
    ed.querySelector('#mm-ne-delete')?.addEventListener('click', () => {
      if (_noteEditorCell) {
        deleteMapNote(_noteEditorCell.level, _noteEditorCell.row, _noteEditorCell.col);
        drawMinimap();
      }
      _closeNoteEditor();
    });
  }
}

function _syncNoteIconButtons() {
  const container = document.getElementById('mm-ne-icons');
  if (!container) return;
  container.querySelectorAll('.mm-ne-icon-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.icon === _noteEditorIcon);
  });
}

function _openNoteEditor(row, col) {
  if (!isFullscreen) return;
  _hideNoteTooltip();
  const ed = document.getElementById('mm-note-editor');
  const titleEl = document.getElementById('mm-ne-title');
  const input = document.getElementById('mm-ne-input');
  const delBtn = document.getElementById('mm-ne-delete');
  if (!ed || !input) return;

  const level = window.currentLevel ?? 0;
  const existing = getMapNote(level, row, col);
  _noteEditorCell = { level, row, col };
  _noteEditorIcon = existing?.icon ?? 'note';
  _noteEditorOpen = true;

  if (titleEl) titleEl.textContent = `Map Note (${col}, ${row})`;
  input.value = existing?.text ?? '';
  if (delBtn) delBtn.style.display = existing ? 'inline-block' : 'none';
  _syncNoteIconButtons();

  ed.classList.add('is-open');
  requestAnimationFrame(() => {
    input.focus();
    input.select();
  });
}

function _saveNoteEditor() {
  if (!_noteEditorCell) return;
  const input = document.getElementById('mm-ne-input');
  const text = input ? input.value : '';
  setMapNote(_noteEditorCell.level, _noteEditorCell.row, _noteEditorCell.col, text, _noteEditorIcon);
  _closeNoteEditor();
  drawMinimap();
}

function _closeNoteEditor() {
  _noteEditorOpen = false;
  _noteEditorCell = null;
  const ed = document.getElementById('mm-note-editor');
  if (ed) ed.classList.remove('is-open');
}

function _hideNoteTooltip() {
  const tip = document.getElementById('mm-note-tooltip');
  if (tip) tip.classList.remove('is-visible');
}

function _clientToGridCell(clientX, clientY) {
  const canvas = document.getElementById('minimap');
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
  const col = Math.floor(x / MM_CELL);
  const row = Math.floor(y / MM_CELL);
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return null;
  return { row, col };
}

function _updateNoteTooltip(clientX, clientY) {
  if (!isFullscreen || _noteEditorOpen) {
    _hideNoteTooltip();
    return;
  }
  const tip = document.getElementById('mm-note-tooltip');
  const wrap = document.getElementById('minimap-wrap');
  if (!tip || !wrap) return;

  const cell = _clientToGridCell(clientX, clientY);
  if (!cell) { _hideNoteTooltip(); return; }

  const note = getMapNote(window.currentLevel ?? 0, cell.row, cell.col);
  if (note) {
    const iconMeta = NOTE_ICON_OPTIONS.find(o => o.id === note.icon) ?? NOTE_ICON_OPTIONS[0];
    const bodyText = note.text || `${iconMeta.label} marker`;
    tip.innerHTML = `<div class="mm-nt-body"></div><div class="mm-nt-sub">Click pin to edit</div>`;
    tip.querySelector('.mm-nt-body').textContent = `${iconMeta.glyph} ${bodyText}`;
  } else {
    const campMarker = getMinimapMarkers().find(
      m => m.type === 'base-camp' && m.row === cell.row && m.col === cell.col
    );
    const explored = getExploredSet(window.currentLevel ?? 0);
    if (!campMarker || !explored?.has(`${cell.row},${cell.col}`)) {
      _hideNoteTooltip();
      return;
    }
    tip.innerHTML = `<div class="mm-nt-body"></div>`;
    tip.querySelector('.mm-nt-body').textContent = `⌂ ${campMarker.label || 'Base Camp'}`;
  }

  const wrapRect = wrap.getBoundingClientRect();
  const localX = clientX - wrapRect.left + 14;
  const localY = clientY - wrapRect.top - 10;
  tip.style.left = Math.min(localX, wrapRect.width - 220) + 'px';
  tip.style.top = Math.max(12, localY) + 'px';
  tip.classList.add('is-visible');
}

export function toggleMinimap() {
  const wrap = document.getElementById('minimap-wrap');
  const btn = document.getElementById('minimap-btn');
  if (!wrap) return;
  const wasHidden = wrap.classList.contains('hud-hidden');
  wrap.classList.toggle('hud-hidden');
  const isNowHidden = wrap.classList.contains('hud-hidden');
  if (btn) btn.classList.toggle('mm-btn--hidden', !isNowHidden);
  if (wasHidden) resetPan();
}

function _initPanDrag() {
  const vp = document.getElementById('mm-viewport');
  if (!vp) return;

  let dragging = false;
  let movedDist = 0;
  let dragStart = { x: 0, y: 0 };
  let dragStartPan = { x: 0, y: 0 };

  vp.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    movedDist = 0;
    dragStart = { x: e.clientX, y: e.clientY };
    dragStartPan = { ...panOffset };
    vp.classList.add('is-dragging');
    _hideNoteTooltip();
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    movedDist = Math.max(movedDist, Math.hypot(dx, dy));
    panOffset.x = dragStartPan.x + dx;
    panOffset.y = dragStartPan.y + dy;
    _centerCanvas();
  });

  document.addEventListener('mouseup', (e) => {
    if (!dragging) return;
    dragging = false;
    vp.classList.remove('is-dragging');

    // Clean click (not a pan drag) in expanded view opens the map note editor
    if (isFullscreen && movedDist < 5) {
      const cell = _clientToGridCell(e.clientX, e.clientY);
      if (cell) _openNoteEditor(cell.row, cell.col);
    }
  });

  // Hover tooltips for player notes (expanded view only)
  vp.addEventListener('mousemove', (e) => {
    if (dragging) return;
    _updateNoteTooltip(e.clientX, e.clientY);
  });
  vp.addEventListener('mouseleave', () => _hideNoteTooltip());

  // Double-click in compact minimap mode snaps pan back to center on the party
  vp.addEventListener('dblclick', () => {
    if (!isFullscreen) resetPan();
  });

  vp.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    dragging = true;
    dragStart = { x: t.clientX, y: t.clientY };
    dragStartPan = { ...panOffset };
    e.preventDefault();
  }, { passive: false });

  document.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    const t = e.touches[0];
    panOffset.x = dragStartPan.x + (t.clientX - dragStart.x);
    panOffset.y = dragStartPan.y + (t.clientY - dragStart.y);
    _centerCanvas();
  });

  document.addEventListener('touchend', () => { dragging = false; });
}

export function resetPan() {
  panOffset = { x: 0, y: 0 };
  drawMinimap();
}

export function changeZoom(delta) {
  zoomLevel = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomLevel + delta));
  _updateCellSize();
  drawMinimap();
}

export function changeSize(delta) {
  if (isFullscreen) return;
  displaySize = Math.min(SIZE_MAX, Math.max(SIZE_MIN, displaySize + delta));
  _setViewport(displaySize);
  _updateCellSize();
  drawMinimap();
}

export function toggleFullscreen() {
  const wrap = document.getElementById('minimap-wrap');
  const btn = document.getElementById('mm-fullscreen');
  isFullscreen = !isFullscreen;
  wrap.classList.toggle('mm-fullscreen', isFullscreen);
  if (isFullscreen) {
    const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.85);
    _setViewport(size);
    if (btn) btn.title = 'Exit Fullscreen';
  } else {
    _closeNoteEditor();
    _hideNoteTooltip();
    _setViewport(displaySize);
    if (btn) btn.title = 'Fullscreen';
  }
  _updateCellSize();
  drawMinimap();
}

export function drawMinimap() {
  if (!mmCtx) return;
  // Resize the canvas/cell to the *current* map bounds. ROWS/COLS are live
  // bindings that change on every level swap (changeMapArray).
  _updateCellSize();

  const levelNum = window.currentLevel ?? 0;
  const levelSeed = (Number(levelNum) || 0) * 997 + 13;

  // Reveal area around the party unless a save-restore is still mid-flight
  // (during restore, loadLevel temporarily places the player at the start cell).
  if (!window._isRestoring) {
    revealAround(levelNum, player.gridRow, player.gridCol, dungeonMap);
  }

  const explored = getExploredSet(levelNum);
  const isExplored = (r, c) => (explored ? explored.has(`${r},${c}`) : false);

  mmCtx.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
  mmCtx.clearRect(0, 0, canvasCssW, canvasCssH);

  // Collect wall edges and unexplored-passage frontiers while iterating
  // explored cells so we only scan the grid once.
  const wallEdges = [];
  const frontierEdges = [];
  const hatchEdges = [];

  // ── PASS 1: Explored floor polygons (organic jittered parchment wash) ──
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isExplored(r, c)) continue;

      const cell = dungeonMap[r][c];
      if (cell === 1 || cell === 7) continue;

      // Collect bordering walls & unexplored open frontiers
      const neighbors = [
        { nr: r - 1, nc: c, r0: r,     c0: c,     r1: r,     c1: c + 1, dx: 0,  dy: -1 }, // North
        { nr: r + 1, nc: c, r0: r + 1, c0: c,     r1: r + 1, c1: c + 1, dx: 0,  dy: 1  }, // South
        { nr: r, nc: c - 1, r0: r,     c0: c,     r1: r + 1, c1: c,     dx: -1, dy: 0  }, // West
        { nr: r, nc: c + 1, r0: r,     c0: c + 1, r1: r + 1, c1: c + 1, dx: 1,  dy: 0  }, // East
      ];
      for (const n of neighbors) {
        if (_isSolidWall(n.nr, n.nc)) {
          wallEdges.push(n);
          if (MM_CELL >= 5) hatchEdges.push(n);
        } else if (!isExplored(n.nr, n.nc)) {
          frontierEdges.push(n);
        }
      }

      if (cell === 5 || cell === 14) continue; // Skip holes and chasm void

      const pTL = _corner(r, c, levelSeed);
      const pTR = _corner(r, c + 1, levelSeed);
      const pBR = _corner(r + 1, c + 1, levelSeed);
      const pBL = _corner(r + 1, c, levelSeed);

      if (CELL_COLORS[cell]) {
        mmCtx.fillStyle = CELL_COLORS[cell];
      } else {
        // Subtle mottled parchment/stone wash per tile (deterministic)
        const v = _hash(r, c, levelSeed + 53); // [-1, 1)
        const lum = Math.round(102 + v * 15);
        const rCh = Math.round(lum * 1.12);
        const gCh = Math.round(lum * 0.94);
        const bCh = Math.round(lum * 0.68);
        const alpha = (0.36 + v * 0.05).toFixed(3);
        mmCtx.fillStyle = `rgba(${rCh}, ${gCh}, ${bCh}, ${alpha})`;
      }

      mmCtx.beginPath();
      mmCtx.moveTo(pTL.x, pTL.y);
      mmCtx.lineTo(pTR.x, pTR.y);
      mmCtx.lineTo(pBR.x, pBR.y);
      mmCtx.lineTo(pBL.x, pBL.y);
      mmCtx.closePath();
      mmCtx.fill();

      // Tiny hand-drawn details on special tiles (stairs, portcullis, bridge)
      if (MM_CELL >= 6) {
        const cx = (pTL.x + pTR.x + pBR.x + pBL.x) * 0.25;
        const cy = (pTL.y + pTR.y + pBR.y + pBL.y) * 0.25;

        if (cell === 6) {
          // Hand-drawn stair steps
          mmCtx.strokeStyle = 'rgba(235, 215, 175, 0.68)';
          mmCtx.lineWidth = Math.max(0.75, MM_CELL * 0.08);
          mmCtx.beginPath();
          for (let s = -1; s <= 1; s++) {
            const sy = cy + s * MM_CELL * 0.22;
            mmCtx.moveTo(cx - MM_CELL * 0.28, sy);
            mmCtx.lineTo(cx + MM_CELL * 0.28, sy);
          }
          mmCtx.stroke();
        } else if (cell === 0) {
          // Occasional faint parchment stipple / stone fleck (replaces crisp digital grid)
          const fleck = _hash(r, c, levelSeed + 79);
          if (fleck > 0.35) {
            const fx = cx + _hash(r, c, levelSeed + 83) * MM_CELL * 0.26;
            const fy = cy + _hash(r, c, levelSeed + 89) * MM_CELL * 0.26;
            const flen = MM_CELL * (0.10 + (fleck - 0.35) * 0.14);
            const fang = _hash(r, c, levelSeed + 97) * Math.PI;
            mmCtx.strokeStyle = fleck > 0.68
              ? 'rgba(230, 205, 160, 0.14)'
              : 'rgba(18, 12, 6, 0.22)';
            mmCtx.lineWidth = Math.max(0.5, MM_CELL * 0.05);
            mmCtx.beginPath();
            mmCtx.moveTo(fx - Math.cos(fang) * flen, fy - Math.sin(fang) * flen);
            mmCtx.lineTo(fx + Math.cos(fang) * flen, fy + Math.sin(fang) * flen);
            mmCtx.stroke();
          }
        }
      }
    }
  }

  // ── PASS 2: Hand-drawn wall-side cross-hatching (classic dungeon map rock ticks) ──
  if (hatchEdges.length > 0) {
    mmCtx.strokeStyle = 'rgba(195, 170, 130, 0.20)';
    mmCtx.lineWidth = Math.max(0.55, MM_CELL * 0.06);
    mmCtx.lineCap = 'round';
    mmCtx.beginPath();

    for (const e of hatchEdges) {
      const p0 = _corner(e.r0, e.c0, levelSeed);
      const p1 = _corner(e.r1, e.c1, levelSeed);
      const ticks = MM_CELL >= 10 ? 3 : 2;
      for (let i = 0; i < ticks; i++) {
        const t = (i + 0.5) / ticks + _hash(e.nr * 3 + i, e.nc * 5 + e.dx, levelSeed + 307) * 0.09;
        const bx = p0.x + (p1.x - p0.x) * t;
        const by = p0.y + (p1.y - p0.y) * t;
        const hLen = MM_CELL * (0.26 + Math.abs(_hash(e.nr, e.nc + i, levelSeed + 313)) * 0.24);
        const slant = _hash(e.nr + i, e.nc, levelSeed + 317) * 0.45;
        // Outward into the wall mass, slightly slanted like hand cross-hatching
        const hx = (e.dx + (e.dy !== 0 ? slant : 0)) * hLen;
        const hy = (e.dy + (e.dx !== 0 ? slant : 0)) * hLen;
        mmCtx.moveTo(bx + e.dx * MM_CELL * 0.08, by + e.dy * MM_CELL * 0.08);
        mmCtx.lineTo(bx + hx, by + hy);
      }
    }
    mmCtx.stroke();
  }

  // ── PASS 3: Soft feathered fog-of-war frontier on unexplored open passages ──
  // Open edges (not walls!) get a soft dark smoky fade instead of a hard line,
  // making unexplored corridors and rooms immediately recognizable.
  if (frontierEdges.length > 0) {
    for (const f of frontierEdges) {
      const p0 = _corner(f.r0, f.c0, levelSeed);
      const p1 = _corner(f.r1, f.c1, levelSeed);
      const mx = (p0.x + p1.x) * 0.5;
      const my = (p0.y + p1.y) * 0.5;
      const depth = MM_CELL * 0.65;

      const grad = mmCtx.createLinearGradient(
        mx + f.dx * (depth * 0.35),
        my + f.dy * (depth * 0.35),
        mx - f.dx * depth,
        my - f.dy * depth
      );
      grad.addColorStop(0, 'rgba(10, 8, 5, 0.82)');
      grad.addColorStop(0.5, 'rgba(14, 10, 6, 0.35)');
      grad.addColorStop(1, 'rgba(14, 10, 6, 0)');

      mmCtx.fillStyle = grad;
      mmCtx.beginPath();
      mmCtx.moveTo(p0.x + f.dx * depth * 0.35, p0.y + f.dy * depth * 0.35);
      mmCtx.lineTo(p1.x + f.dx * depth * 0.35, p1.y + f.dy * depth * 0.35);
      mmCtx.lineTo(p1.x - f.dx * depth, p1.y - f.dy * depth);
      mmCtx.lineTo(p0.x - f.dx * depth, p0.y - f.dy * depth);
      mmCtx.closePath();
      mmCtx.fill();
    }
  }

  // ── PASS 4: Ragged hand-inked wall outlines (multi-pass quill stroke) ──
  if (wallEdges.length > 0) {
    const baseWidth = Math.max(1.1, Math.min(2.4, MM_CELL * 0.15));
    mmCtx.lineCap = 'round';
    mmCtx.lineJoin = 'round';

    // 4a. Dark sepia under-stroke for ink depth & contrast
    mmCtx.strokeStyle = 'rgba(10, 7, 4, 0.85)';
    mmCtx.lineWidth = baseWidth * 2.1;
    mmCtx.beginPath();
    for (const e of wallEdges) {
      _traceRaggedEdge(mmCtx, e.r0, e.c0, e.r1, e.c1, levelSeed, 0, 0);
    }
    mmCtx.stroke();

    // 4b. Primary ragged aged-parchment ink line
    mmCtx.strokeStyle = 'rgba(224, 200, 154, 0.90)';
    mmCtx.lineWidth = baseWidth;
    mmCtx.beginPath();
    for (const e of wallEdges) {
      _traceRaggedEdge(mmCtx, e.r0, e.c0, e.r1, e.c1, levelSeed, 0, 0);
    }
    mmCtx.stroke();

    // 4c. Subtle sketchy quill double-stroke with slight corner overshoot
    if (MM_CELL >= 6) {
      mmCtx.strokeStyle = 'rgba(238, 216, 172, 0.24)';
      mmCtx.lineWidth = Math.max(0.6, baseWidth * 0.55);
      mmCtx.beginPath();
      const overshoot = MM_CELL * 0.075;
      for (const e of wallEdges) {
        _traceRaggedEdge(mmCtx, e.r0, e.c0, e.r1, e.c1, levelSeed, 1, overshoot);
      }
      mmCtx.stroke();
    }
  }

  // ── PASS 4.5: Discovered point-of-interest markers (pits, gates, chests, doors, portals, NPCs, stations) ──
  const drawnPortcullises = new Set();

  // Map-grid pits (CELL_HOLE = 5) on explored tiles
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (!isExplored(r, c)) continue;
      const cell = dungeonMap[r][c];
      if (cell === 5) {
        _drawPitMarker(mmCtx, c * MM_CELL + MM_CELL / 2, r * MM_CELL + MM_CELL / 2, MM_CELL);
      }
    }
  }

  // Registered object markers on explored tiles
  const markers = getMinimapMarkers();
  const baseCampMarkers = [];
  for (const m of markers) {
    if (!isExplored(m.row, m.col)) continue;
    const mx = m.col * MM_CELL + MM_CELL / 2;
    const my = m.row * MM_CELL + MM_CELL / 2;

    if (m.type === 'base-camp') {
      baseCampMarkers.push({ mx, my });
    } else if (m.type === 'portcullis') {
      const key = `${m.row},${m.col}`;
      drawnPortcullises.add(key);
      const isClosed = dungeonMap[m.row]?.[m.col] === 4;
      _drawPortcullisMarker(mmCtx, mx, my, MM_CELL, m.row, m.col, isClosed);
    } else if (m.type === 'boss-portcullis') {
      const key = `${m.row},${m.col}`;
      drawnPortcullises.add(key);
      const isClosed = dungeonMap[m.row]?.[m.col] === 4;
      const bossDead = typeof m.isBossDead === 'function' ? m.isBossDead() : false;
      _drawBossPortcullisMarker(mmCtx, mx, my, MM_CELL, m.row, m.col, isClosed, bossDead);
    } else if (m.type === 'chest' || m.type === 'treasure-pile') {
      const empty = typeof m.isEmpty === 'function' ? m.isEmpty() : false;
      _drawChestMarker(mmCtx, mx, my, MM_CELL, empty, m.type === 'treasure-pile');
    } else if (m.type === 'rack') {
      const empty = typeof m.isEmpty === 'function' ? m.isEmpty() : false;
      _drawRackMarker(mmCtx, mx, my, MM_CELL, empty);
    } else if (m.type === 'cabinet') {
      const empty = typeof m.isEmpty === 'function' ? m.isEmpty() : false;
      _drawCabinetMarker(mmCtx, mx, my, MM_CELL, empty);
    } else if (m.type === 'door') {
      _drawDoorMarker(mmCtx, mx, my, MM_CELL);
    } else if (m.type === 'portal') {
      _drawPortalMarker(mmCtx, mx, my, MM_CELL);
    } else if (m.type === 'crystal') {
      _drawCrystalMarker(mmCtx, mx, my, MM_CELL);
    } else if (m.type === 'merchant') {
      _drawMerchantMarker(mmCtx, mx, my, MM_CELL, m.shopType);
    } else if (m.type === 'npc') {
      _drawNpcMarker(mmCtx, mx, my, MM_CELL);
    } else if (m.type === 'anvil') {
      _drawAnvilMarker(mmCtx, mx, my, MM_CELL);
    } else if (m.type === 'alchemy') {
      _drawAlchemyMarker(mmCtx, mx, my, MM_CELL);
    }
  }

  // Fallback: any CELL_PORTCULLIS (4) cell in dungeonMap without an explicit marker
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (dungeonMap[r][c] === 4 && isExplored(r, c) && !drawnPortcullises.has(`${r},${c}`)) {
        _drawPortcullisMarker(mmCtx, c * MM_CELL + MM_CELL / 2, r * MM_CELL + MM_CELL / 2, MM_CELL, r, c, true);
      }
    }
  }

  // High-visibility base-camp return beacons drawn on top of regular markers
  for (const bc of baseCampMarkers) {
    _drawBaseCampMarker(mmCtx, bc.mx, bc.my, MM_CELL);
  }

  // ── PASS 4.7: Player-placed notes & pins (distinct crimson wax-seal markers) ──
  const playerNotes = getMapNotesForLevel(levelNum);
  for (const note of playerNotes) {
    if (note.row < 0 || note.row >= ROWS || note.col < 0 || note.col >= COLS) continue;
    _drawPlayerNoteMarker(
      mmCtx,
      note.col * MM_CELL + MM_CELL / 2,
      note.row * MM_CELL + MM_CELL / 2,
      MM_CELL,
      note.icon
    );
  }

  // ── PASS 5: Player marker — high-contrast notched arrowhead / dart ──
  const px = player.gridCol * MM_CELL + MM_CELL / 2;
  const py = player.gridRow * MM_CELL + MM_CELL / 2;
  const angle = -FACING_ANGLES[player.facing];

  mmCtx.save();
  mmCtx.translate(px, py);
  mmCtx.rotate(angle);   // 0 rad points "up" (-y) on canvas, which is forward

  const size   = Math.max(7.5, MM_CELL * 0.62);
  const tipY   = -size * 1.10;
  const wingX  =  size * 0.78;
  const tailY  =  size * 0.85;
  const notchY =  size * 0.42;

  // Soft dark drop shadow to lift the dart cleanly off parchment & floor washes
  mmCtx.save();
  mmCtx.shadowColor = 'rgba(4, 10, 14, 0.75)';
  mmCtx.shadowBlur = Math.max(2.5, size * 0.45);
  mmCtx.fillStyle = '#3cf2ff';
  mmCtx.beginPath();
  mmCtx.moveTo(0, tipY);
  mmCtx.lineTo(wingX, tailY);
  mmCtx.lineTo(0, notchY);
  mmCtx.lineTo(-wingX, tailY);
  mmCtx.closePath();
  mmCtx.fill();
  mmCtx.restore();

  // Left facet — bright ice-cyan highlight for crisp 3D compass-needle ridge
  mmCtx.fillStyle = '#9cfaff';
  mmCtx.beginPath();
  mmCtx.moveTo(0, tipY);
  mmCtx.lineTo(0, notchY);
  mmCtx.lineTo(-wingX, tailY);
  mmCtx.closePath();
  mmCtx.fill();

  // Right facet — deeper arcane cyan for unmistakable directional contrast
  mmCtx.fillStyle = '#18b8d8';
  mmCtx.beginPath();
  mmCtx.moveTo(0, tipY);
  mmCtx.lineTo(wingX, tailY);
  mmCtx.lineTo(0, notchY);
  mmCtx.closePath();
  mmCtx.fill();

  // Bold dark outline around the full dart silhouette
  mmCtx.strokeStyle = 'rgba(6, 16, 22, 0.96)';
  mmCtx.lineWidth = Math.max(1.4, Math.min(2.4, size * 0.22));
  mmCtx.lineJoin = 'miter';
  mmCtx.miterLimit = 3;
  mmCtx.beginPath();
  mmCtx.moveTo(0, tipY);
  mmCtx.lineTo(wingX, tailY);
  mmCtx.lineTo(0, notchY);
  mmCtx.lineTo(-wingX, tailY);
  mmCtx.closePath();
  mmCtx.stroke();

  mmCtx.restore();

  // Center canvas on player after each draw
  _centerCanvas();
}

// ─────────────────────────────────────────────
//  STATUS BAR
// ─────────────────────────────────────────────
const elPos = document.getElementById('st-pos');
const elFacing = document.getElementById('st-facing');
const elLevel = document.getElementById('st-level');

export const LEVEL_NAMES = {
  0: 'Crystal Vault',
  1: 'The Western Dungeon',
  2: 'Level 2',
  3: 'Level 3',
  4: 'Level 4',
  5: 'Hall of Heroes',
  60: 'The Crow Realm',
  70: 'Flame Zone',
  71: 'Ice Zone',
  99: 'The Arena'
};

export function updateStatus() {
  elPos.textContent = `(${player.gridCol}, ${player.gridRow})`;
  elFacing.textContent = FACING_NAMES[player.facing];
  const lv = window.currentLevel ?? 0;
  elLevel.textContent = LEVEL_NAMES[lv] ?? `Level ${lv}`;
}

// ─────────────────────────────────────────────
//  VICTORY MESSAGE
// ─────────────────────────────────────────────
let _messageDismissTimer = null;
let _messageHideTimer = null;
export function showMessage(html, duration = 2500) {
  const el = document.getElementById('message');
  if (!el) return;
  if (_messageDismissTimer) { clearTimeout(_messageDismissTimer); _messageDismissTimer = null; }
  if (_messageHideTimer) { clearTimeout(_messageHideTimer); _messageHideTimer = null; }

  el.innerHTML = html;
  el.style.display = 'block';
  // Force reflow so re-triggering a message cleanly animates/stays visible
  void el.offsetWidth;
  el.classList.add('msg-visible');

  _messageDismissTimer = setTimeout(() => {
    el.classList.remove('msg-visible');
    _messageDismissTimer = null;
    _messageHideTimer = setTimeout(() => {
      el.style.display = 'none';
      _messageHideTimer = null;
    }, 380);
  }, duration);
}
