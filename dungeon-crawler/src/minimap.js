import { dungeonMap, ROWS, COLS } from './map.js';
import { player, FACING_ANGLES, FACING_NAMES } from './player.js';
import { revealAround, getExploredSet } from './explored.js';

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
const SIZE_STEP = 32;
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 4.0;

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

// Position canvas inside viewport: player-centered + pan offset
function _centerCanvas() {
  const canvas = document.getElementById('minimap');
  const vp = document.getElementById('mm-viewport');
  if (!canvas || !vp) return;

  const px = player.gridCol * MM_CELL + MM_CELL / 2;
  const py = player.gridRow * MM_CELL + MM_CELL / 2;

  let left = vpSize / 2 - px + panOffset.x;
  let top = vpSize / 2 - py + panOffset.y;

  // X axis — clamp, or center when map is smaller than viewport
  if (canvasCssW <= vpSize) {
    left = (vpSize - canvasCssW) / 2;
  } else {
    left = Math.max(vpSize - canvasCssW, Math.min(0, left));
  }

  // Y axis
  if (canvasCssH <= vpSize) {
    top = (vpSize - canvasCssH) / 2;
  } else {
    top = Math.max(vpSize - canvasCssH, Math.min(0, top));
  }

  canvas.style.left = left + 'px';
  canvas.style.top = top + 'px';
}

export function initMinimap() {
  const canvas = document.getElementById('minimap');
  _setViewport(displaySize);
  _updateCellSize();
  mmCtx = canvas.getContext('2d');

  document.getElementById('mm-zoom-in')?.addEventListener('click', () => changeZoom(0.25));
  document.getElementById('mm-zoom-out')?.addEventListener('click', () => changeZoom(-0.25));
  document.getElementById('mm-size-up')?.addEventListener('click', () => changeSize(SIZE_STEP));
  document.getElementById('mm-size-down')?.addEventListener('click', () => changeSize(-SIZE_STEP));
  document.getElementById('mm-fullscreen')?.addEventListener('click', () => toggleFullscreen());
  document.getElementById('mm-icon-toggle')?.addEventListener('click', () => toggleMinimap());
  document.getElementById('minimap-btn')?.addEventListener('click', () => toggleMinimap());

  _initPanDrag();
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
  let dragStart = { x: 0, y: 0 };
  let dragStartPan = { x: 0, y: 0 };

  vp.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY };
    dragStartPan = { ...panOffset };
    vp.classList.add('is-dragging');
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    panOffset.x = dragStartPan.x + (e.clientX - dragStart.x);
    panOffset.y = dragStartPan.y + (e.clientY - dragStart.y);
    _centerCanvas();
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    vp.classList.remove('is-dragging');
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
          mmCtx.strokeStyle = 'rgba(235, 215, 175, 0.55)';
          mmCtx.lineWidth = Math.max(0.6, MM_CELL * 0.07);
          mmCtx.beginPath();
          for (let s = -1; s <= 1; s++) {
            const sy = cy + s * MM_CELL * 0.22;
            mmCtx.moveTo(cx - MM_CELL * 0.28, sy);
            mmCtx.lineTo(cx + MM_CELL * 0.28, sy);
          }
          mmCtx.stroke();
        } else if (cell === 4) {
          // Closed portcullis cross-bars
          mmCtx.strokeStyle = 'rgba(220, 195, 150, 0.72)';
          mmCtx.lineWidth = Math.max(0.8, MM_CELL * 0.09);
          mmCtx.beginPath();
          mmCtx.moveTo(cx - MM_CELL * 0.26, cy - MM_CELL * 0.26);
          mmCtx.lineTo(cx + MM_CELL * 0.26, cy + MM_CELL * 0.26);
          mmCtx.moveTo(cx + MM_CELL * 0.26, cy - MM_CELL * 0.26);
          mmCtx.lineTo(cx - MM_CELL * 0.26, cy + MM_CELL * 0.26);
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

  // ── PASS 5: Player marker — high-contrast arcane cyan beacon + vision cone ──
  const px = player.gridCol * MM_CELL + MM_CELL / 2;
  const py = player.gridRow * MM_CELL + MM_CELL / 2;
  const angle = -FACING_ANGLES[player.facing];

  mmCtx.save();
  mmCtx.translate(px, py);
  mmCtx.rotate(angle);   // 0 rad points "up" on canvas, which is forward

  const dotR    = Math.max(3.8, MM_CELL * 0.34);   // prominent player position dot
  const coneR   = Math.max(12, MM_CELL * 1.45);    // directional vision cone reach
  const halfArc = Math.PI / 8.5;                   // ~42° field-of-view cone

  // Directional vision cone fanning forward
  const coneGrad = mmCtx.createRadialGradient(0, 0, dotR * 0.4, 0, 0, coneR);
  coneGrad.addColorStop(0,   'rgba(80, 244, 255, 0.52)');
  coneGrad.addColorStop(0.55,'rgba(56, 214, 245, 0.20)');
  coneGrad.addColorStop(1,   'rgba(56, 214, 245, 0)');
  mmCtx.fillStyle = coneGrad;
  mmCtx.beginPath();
  mmCtx.moveTo(0, 0);
  mmCtx.arc(0, 0, coneR, -Math.PI / 2 - halfArc, -Math.PI / 2 + halfArc);
  mmCtx.closePath();
  mmCtx.fill();

  // Subtle leading edges on the cone
  mmCtx.strokeStyle = 'rgba(150, 250, 255, 0.72)';
  mmCtx.lineWidth = 0.75;
  mmCtx.beginPath();
  mmCtx.moveTo(0, 0);
  mmCtx.lineTo(Math.cos(-Math.PI / 2 - halfArc) * coneR, Math.sin(-Math.PI / 2 - halfArc) * coneR);
  mmCtx.moveTo(0, 0);
  mmCtx.lineTo(Math.cos(-Math.PI / 2 + halfArc) * coneR, Math.sin(-Math.PI / 2 + halfArc) * coneR);
  mmCtx.stroke();

  // Outer beacon halo so the party is spotted immediately at any zoom
  const haloR = dotR * 2.2;
  const haloGrad = mmCtx.createRadialGradient(0, 0, dotR * 0.5, 0, 0, haloR);
  haloGrad.addColorStop(0, 'rgba(60, 242, 255, 0.48)');
  haloGrad.addColorStop(1, 'rgba(60, 242, 255, 0)');
  mmCtx.fillStyle = haloGrad;
  mmCtx.beginPath();
  mmCtx.arc(0, 0, haloR, 0, Math.PI * 2);
  mmCtx.fill();

  // Player dot — vivid cyan beacon with bold dark outline
  mmCtx.fillStyle = '#3cf2ff';
  mmCtx.strokeStyle = 'rgba(6, 16, 22, 0.95)';
  mmCtx.lineWidth = 1.6;
  mmCtx.beginPath();
  mmCtx.arc(0, 0, dotR, 0, Math.PI * 2);
  mmCtx.fill();
  mmCtx.stroke();

  // Bright inner specular core for crisp jewel-like legibility
  mmCtx.fillStyle = '#e8ffff';
  mmCtx.beginPath();
  mmCtx.arc(0, 0, Math.max(1.2, dotR * 0.36), 0, Math.PI * 2);
  mmCtx.fill();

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
