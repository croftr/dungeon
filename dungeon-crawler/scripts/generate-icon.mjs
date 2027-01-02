#!/usr/bin/env node
/**
 * generate-icon.mjs
 *
 * Generates unified dark-fantasy RPG inventory icons matching the house style
 * (anchored to public/icons/weapons/goblin_club.webp) with clean transparent
 * cutouts, zero baked-in borders/backgrounds, consistent framing, and WebP output.
 *
 * Supports both single-icon generation and 3x3 sprite-sheet batch generation
 * (--grid 3) which generates 9 icons per API call (~9x cheaper and more cohesive).
 *
 * Usage:
 *   # 3x3 sprite-sheet batch from one or more item JSON files (staging dir)
 *   node scripts/generate-icon.mjs --grid 3 \
 *     --from-json src/data/items/chest.json,src/data/items/hands.json \
 *     --out-dir scratch/armor-pilot --force
 *
 *   # Single-icon batch from an item JSON
 *   node scripts/generate-icon.mjs --from-json src/data/items/belt.json --out-dir scratch/belt-pilot
 *
 *   # Single icon
 *   node scripts/generate-icon.mjs \
 *     --name "Leather Belt" \
 *     --category belt \
 *     --desc "A plain leather belt with iron buckle." \
 *     --ref public/icons/belt/leather_belt.webp \
 *     --out public/icons/belt/leather_belt.webp
 *
 * Options:
 *   --grid <N>           Generate NxN icons per API call (e.g. --grid 3 for 9 icons/call)
 *   --skip-transparent   Skip items whose existing icon already has transparent corners
 *   --model <name>       Preferred Gemini image model (default: gemini-3-pro-image-preview)
 *   --style-ref <path>   Golden style reference (default: public/icons/weapons/goblin_club.webp)
 *   --size <px>          Output square size in px (default: 128)
 *   --padding <0..0.3>   Transparent margin ratio on each side (default: 0.08)
 *   --force              Overwrite existing output files
 *   --save-raw           Also save the raw pre-cutout PNG(s) alongside output for debugging
 *   --in-place           (with --from-json) Write directly to public/<item.icon> (as .webp)
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const DEFAULT_STYLE_REF = 'public/icons/weapons/goblin_club.webp';
const DEFAULT_MODELS = [
  'gemini-3-pro-image-preview',
  'gemini-2.5-flash-image',
];

// Category-specific framing & orientation rules for visual cohesion
const CATEGORY_FRAMING = {
  belt: '3/4 slightly elevated front view of the belt coiled in a natural circular/oval waist loop, floating freely with NO display stand or surface; buckle centered slightly front-left or front.',
  weapons: 'Clean 45-degree diagonal orientation from bottom-left (handle/grip) to top-right (blade/head/tip), floating freely with no ground shadow.',
  ammo: 'Clean 45-degree diagonal bundle of arrows or bolts from bottom-left (fletching) to top-right (arrowheads), bound neatly with a leather strap.',
  chest: 'Front-facing slightly 3/4 heroic view of the chest armor, vest, tunic, or mantle shaped as if worn on an invisible torso — NEVER a flat swatch or framed tile, NO mannequin or stand.',
  head: 'Slight 3/4 front view of the helmet, hood, or circlet facing gently to the right, floating freely with NO mannequin or stand.',
  hands: 'Paired gauntlets or gloves angled neatly side-by-side in a dynamic slight 3/4 view, floating freely.',
  feet: 'Paired boots angled neatly in a slight 3/4 view, one slightly forward of the other.',
  legs: 'Front-facing slightly 3/4 view of the greaves or trousers shaped as if worn, NO mannequin.',
  cloak: 'Front-facing 3/4 draped view of the cloak/mantle hanging gracefully from an invisible collar clasp.',
  shields: 'Slight 3/4 front view of the shield tilted gently to show its rim thickness and boss.',
  rings: 'Slight 3/4 elevated view of the ring angled to showcase its band, bezel, or gem.',
  neck: 'Front-facing draped view of the amulet/necklace hanging from an invisible neck, pendant centered near the lower third.',
  potions: 'Slight 3/4 front view of the glass vial/flask upright with cork/stopper and rich painterly liquid inside.',
  scrolls: 'Clean 45-degree diagonal view of the tied parchment scroll from bottom-left to top-right.',
  ingredients: 'Centered slight 3/4 hero view of the crafting material or specimen, crisp readable silhouette.',
  key: 'Clean 45-degree diagonal view of the ornate dungeon key from bottom-left (bow) to top-right (bit).',
  relic: 'Centered slight 3/4 hero view of the ancient relic/artifact.',
  tomes: 'Slight 3/4 front view of the thick leather-bound grimoire tilted to show cover relief and aged page edges.',
  spell: 'Bold, iconic, immediately readable dark-fantasy magical spell effect or arcane emblem floating freely in mid-air — NO circular medallion frame, NO rune border ring, NO square box, NO background glow haze bleeding to the edges. Crisp painterly silhouette.',
  default: 'Centered slight 3/4 hero view of the RPG item, floating freely with no stand or surface.',
};

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) throw new Error('.env.local not found and GEMINI_API_KEY not set');
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^GEMINI_API_KEY\s*=\s*(.+)$/);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  throw new Error('GEMINI_API_KEY not found in .env.local');
}

function parseArgs(argv) {
  const args = {
    styleRef: DEFAULT_STYLE_REF,
    size: 128,
    padding: 0.08,
    grid: 1,
    force: false,
    saveRaw: false,
    inPlace: false,
    skipTransparent: false,
    noSubjectRef: false,
    fromJsons: [],
    model: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--force') args.force = true;
    else if (k === '--save-raw') args.saveRaw = true;
    else if (k === '--in-place') args.inPlace = true;
    else if (k === '--skip-transparent') args.skipTransparent = true;
    else if (k === '--no-subject-ref') args.noSubjectRef = true;
    else if (k === '--from-json') {
      const val = argv[++i];
      for (const p of val.split(',').map((s) => s.trim()).filter(Boolean)) {
        args.fromJsons.push(p);
      }
    }
    else if (k === '--out-dir') args.outDir = argv[++i];
    else if (k === '--out') args.out = argv[++i];
    else if (k === '--name') args.name = argv[++i];
    else if (k === '--category') args.category = argv[++i];
    else if (k === '--desc') args.desc = argv[++i];
    else if (k === '--ref') args.ref = argv[++i];
    else if (k === '--style-ref') args.styleRef = argv[++i];
    else if (k === '--model') args.model = argv[++i];
    else if (k === '--grid') args.grid = parseInt(argv[++i], 10);
    else if (k === '--size') args.size = parseInt(argv[++i], 10);
    else if (k === '--padding') args.padding = parseFloat(argv[++i]);
    else throw new Error(`Unknown argument: ${k}`);
  }
  return args;
}

async function hasTransparentCorners(filePath) {
  if (!fs.existsSync(filePath)) return false;
  if (path.extname(filePath).toLowerCase() === '.svg') return false;
  try {
    const img = sharp(filePath);
    const meta = await img.metadata();
    if (!meta.hasAlpha) return false;
    const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width, height, channels } = info;
    const coords = [
      [0, 0],
      [Math.max(0, width - 4), 0],
      [0, Math.max(0, height - 4)],
      [Math.max(0, width - 4), Math.max(0, height - 4)],
    ];
    let transp = 0, total = 0;
    for (const [sx, sy] of coords) {
      for (let y = sy; y < Math.min(height, sy + 4); y++) {
        for (let x = sx; x < Math.min(width, sx + 4); x++) {
          if (data[(y * width + x) * channels + 3] < 20) transp++;
          total++;
        }
      }
    }
    return transp / total >= 0.75;
  } catch {
    return false;
  }
}

function buildSinglePrompt({ name, category, description, hasSubjectRef }) {
  const framing = CATEGORY_FRAMING[category] || CATEGORY_FRAMING.default;
  const refInstructions = hasSubjectRef
    ? `Image 1 is the STRICT ART STYLE REFERENCE — match its exact hand-painted dark-fantasy RPG brushwork, muted gritty medieval palette, weathered material rendering (aged leather, pitted iron, scarred wood), soft top-left studio lighting, subtle warm rim highlights, and clean painterly edges (NO thick black cartoon ink outlines).
Image 2 is the SUBJECT DESIGN REFERENCE — preserve the recognizable identity, key motifs, and materials of this item, while completely redesigning it into Image 1's painterly art style and removing any frames, borders, display stands, glowing auras, or backgrounds.`
    : `Image 1 is the STRICT ART STYLE REFERENCE — match its exact hand-painted dark-fantasy RPG brushwork, muted gritty medieval palette, weathered material rendering (aged leather, pitted iron, scarred wood), soft top-left studio lighting, subtle warm rim highlights, and clean painterly edges (NO thick black cartoon ink outlines).`;

  return `${refInstructions}

Paint a single isolated dark-fantasy RPG inventory icon of: "${name}".
${description ? `Item description: ${description}` : ''}

Composition & Framing:
- ${framing}
- The entire item must be fully visible inside the frame with comfortable breathing room (~12% empty margin on all four sides) — never cropped at the edges.
- Strong, immediately readable silhouette at small 64x64 inventory icon size.

CRITICAL Background & Cleanliness Rules:
- Place the item on a COMPLETELY FLAT, SOLID, UNIFORM PURE MAGENTA (#FF00FF) background.
- Strictly NO cast shadows, NO drop shadows, NO fog, NO mist, NO glowing aura, NO vignette, NO gradients on the background.
- Strictly NO border, NO square frame, NO stone frame, NO runes, NO display stand, NO text, NO watermark.
- Avoid using bright magenta/hot-pink on the item itself so the silhouette separates cleanly from the #FF00FF background.`;
}

function buildGridPrompt(gridN, batchSpecs, hasRefSheet) {
  const cellLines = [];
  for (let i = 0; i < gridN * gridN; i++) {
    const r = Math.floor(i / gridN) + 1;
    const c = (i % gridN) + 1;
    const spec = batchSpecs[i];
    if (spec) {
      const framing = CATEGORY_FRAMING[spec.category] || CATEGORY_FRAMING.default;
      cellLines.push(
        `- Row ${r}, Col ${c}: "${spec.name}" — ${spec.description || spec.name} (Framing: ${framing})`
      );
    } else {
      cellLines.push(`- Row ${r}, Col ${c}: LEAVE COMPLETELY EMPTY (solid flat #FF00FF magenta only).`);
    }
  }

  const refBlock = hasRefSheet
    ? `Image 1 is the STRICT ART STYLE REFERENCE — match its exact hand-painted dark-fantasy RPG brushwork, muted gritty medieval palette, weathered material rendering (aged leather, pitted iron, scarred wood, beaten steel), soft top-left studio lighting, subtle warm rim highlights, and clean painterly edges (NO thick black cartoon ink outlines).
Image 2 is a ${gridN}x${gridN} SUBJECT DESIGN REFERENCE GRID matching the exact same Row/Col positions below — use each cell loosely for recognizable motifs/colors while completely repainting every item into Image 1's gritty hand-painted style, stripping ALL frames, borders, runes, glows, stands, and backgrounds (and replacing any flat fabric/chainmail swatches with actual 3D shaped garments/armor).`
    : `Image 1 is the STRICT ART STYLE REFERENCE — match its exact hand-painted dark-fantasy RPG brushwork, muted gritty medieval palette, weathered material rendering (aged leather, pitted iron, scarred wood, beaten steel), soft top-left studio lighting, subtle warm rim highlights, and clean painterly edges (NO thick black cartoon ink outlines).`;

  return `${refBlock}

Paint a ${gridN}x${gridN} RPG inventory icon sprite sheet containing ${batchSpecs.length} completely isolated dark-fantasy items arranged in a STRICT, EVENLY SPACED ${gridN}x${gridN} grid:

${cellLines.join('\n')}

CRITICAL Grid & Background Rules:
- Place ALL items on ONE COMPLETELY FLAT, SOLID, UNIFORM PURE MAGENTA (#FF00FF) background.
- Strictly NO grid lines, NO borders, NO black boxes, NO darker magenta boxes, NO frames, NO cell outlines, NO numbers, NO labels, NO text anywhere on the image.
- Each item must be neatly centered inside its own invisible ${gridN}x${gridN} cell with generous empty #FF00FF magenta gutters between every row and column so NO two items ever touch or overlap.
- Strictly NO cast shadows, NO drop shadows, NO fog, NO mist, NO glowing aura, NO vignette, NO gradients on the magenta background.
- Avoid using bright magenta/hot-pink on the items themselves so every silhouette separates cleanly from the #FF00FF background.`;
}

async function imageToBase64Png(filePath) {
  const buf = await sharp(filePath).png().toBuffer();
  return buf.toString('base64');
}

/**
 * Builds a clean NxN composite PNG from existing raster icons to pass as a
 * spatial subject-reference grid to the image model.
 */
async function buildSubjectRefSheet(gridN, batchSpecs) {
  const cellSize = 192;
  const gap = 24;
  const total = gridN * cellSize + (gridN + 1) * gap;
  const composites = [];

  for (let i = 0; i < batchSpecs.length; i++) {
    const spec = batchSpecs[i];
    if (!spec?.subjectRef || !fs.existsSync(spec.subjectRef)) continue;
    if (path.extname(spec.subjectRef).toLowerCase() === '.svg') continue;
    const r = Math.floor(i / gridN);
    const c = i % gridN;
    const resized = await sharp(spec.subjectRef)
      .resize({ width: cellSize, height: cellSize, fit: 'contain', background: { r: 30, g: 30, b: 30, alpha: 1 } })
      .png()
      .toBuffer();
    composites.push({
      input: resized,
      left: gap + c * (cellSize + gap),
      top: gap + r * (cellSize + gap),
    });
  }

  if (composites.length === 0) return null;
  const buf = await sharp({
    create: { width: total, height: total, channels: 4, background: { r: 24, g: 24, b: 24, alpha: 1 } },
  })
    .composite(composites)
    .png()
    .toBuffer();
  return buf.toString('base64');
}

/**
 * Removes the solid chroma-magenta (#FF00FF) background cleanly using:
 * 1. Corner-sampled background color + 4-connected border flood-fill
 * 2. Interior enclosed chroma-magenta hole punch-out (e.g., gaps between straps/buckles)
 * 3. Soft anti-aliased alpha transition + foreground color decontamination (un-premultiply)
 * 4. Gentle magenta spill suppression on edge pixels
 */
async function removeChromaBackground(rawBuf) {
  const { data, info } = await sharp(rawBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const total = width * height;

  const samplePatch = (sx, sy) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = sy; y < sy + 5; y++) {
      for (let x = sx; x < sx + 5; x++) {
        const idx = (y * width + x) * channels;
        r += data[idx];
        g += data[idx + 1];
        b += data[idx + 2];
        n++;
      }
    }
    return [r / n, g / n, b / n];
  };
  const corners = [
    samplePatch(0, 0),
    samplePatch(width - 5, 0),
    samplePatch(0, height - 5),
    samplePatch(width - 5, height - 5),
  ];
  const bgR = corners.reduce((s, c) => s + c[0], 0) / 4;
  const bgG = corners.reduce((s, c) => s + c[1], 0) / 4;
  const bgB = corners.reduce((s, c) => s + c[2], 0) / 4;

  const distBg = (idx) => {
    const dr = data[idx] - bgR;
    const dg = data[idx + 1] - bgG;
    const db = data[idx + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const FLOOD_TOLERANCE = 95;

  const tryEnqueue = (x, y) => {
    const p = y * width + x;
    if (visited[p]) return;
    visited[p] = 1;
    const idx = p * channels;
    if (distBg(idx) <= FLOOD_TOLERANCE) {
      bgMask[p] = 1;
      queue[qTail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryEnqueue(0, y);
    tryEnqueue(width - 1, y);
  }

  while (qHead < qTail) {
    const p = queue[qHead++];
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) tryEnqueue(x - 1, y);
    if (x + 1 < width) tryEnqueue(x + 1, y);
    if (y > 0) tryEnqueue(x, y - 1);
    if (y + 1 < height) tryEnqueue(x, y + 1);
  }

  const isPureMagenta = (idx) => {
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    return distBg(idx) <= 105 && (r - g) > 75 && (b - g) > 75 && Math.abs(r - b) < 65;
  };

  for (let p = 0; p < total; p++) {
    if (!bgMask[p] && isPureMagenta(p * channels)) {
      bgMask[p] = 1;
    }
  }

  const edgeBand = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (bgMask[p]) continue;
      let nearBg = false;
      for (let dy = -3; dy <= 3 && !nearBg; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -3; dx <= 3; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          if (bgMask[ny * width + nx]) {
            nearBg = true;
            break;
          }
        }
      }
      if (nearBg) edgeBand[p] = 1;
    }
  }

  const out = Buffer.from(data);
  const T_HARD = 60;
  const T_SOFT = 155;

  for (let p = 0; p < total; p++) {
    const idx = p * channels;
    if (bgMask[p]) {
      out[idx] = out[idx + 1] = out[idx + 2] = out[idx + 3] = 0;
      continue;
    }

    if (edgeBand[p]) {
      const r = out[idx], g = out[idx + 1], b = out[idx + 2];
      const d = distBg(idx);

      if (d < T_SOFT) {
        const alpha = Math.max(0, Math.min(1, (d - T_HARD) / (T_SOFT - T_HARD)));
        if (alpha <= 0.02) {
          out[idx] = out[idx + 1] = out[idx + 2] = out[idx + 3] = 0;
          continue;
        }
        let nr = Math.max(0, Math.min(255, (r - (1 - alpha) * bgR) / alpha));
        let ng = Math.max(0, Math.min(255, (g - (1 - alpha) * bgG) / alpha));
        let nb = Math.max(0, Math.min(255, (b - (1 - alpha) * bgB) / alpha));

        const magentaExcess = Math.min(nr, nb) - ng;
        if (magentaExcess > 0) {
          nr = Math.max(0, nr - magentaExcess * 0.85);
          nb = Math.max(0, nb - magentaExcess * 0.85);
        }

        out[idx] = Math.round(nr);
        out[idx + 1] = Math.round(ng);
        out[idx + 2] = Math.round(nb);
        out[idx + 3] = Math.round(alpha * 255);
      } else {
        const magentaExcess = Math.min(r, b) - g;
        if (magentaExcess > 12) {
          out[idx] = Math.round(Math.max(0, r - magentaExcess * 0.65));
          out[idx + 2] = Math.round(Math.max(0, b - magentaExcess * 0.65));
        }
      }
    }
  }

  return sharp(out, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/**
 * Finds the cleanest transparent gutter near each ideal grid split line
 * (searching +/-12% around each k/gridN boundary) so shifted items never clip.
 */
async function sliceGridCutout(cutoutPngBuf, gridN) {
  const { data, info } = await sharp(cutoutPngBuf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const colCounts = new Int32Array(width);
  const rowCounts = new Int32Array(height);

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + 3] > 20) {
        colCounts[x]++;
        rowSum++;
      }
    }
    rowCounts[y] = rowSum;
  }

  const findBestSplit = (counts, totalLen, ideal) => {
    const radius = Math.round(totalLen * 0.12);
    const lo = Math.max(1, ideal - radius);
    const hi = Math.min(totalLen - 2, ideal + radius);

    // Find minimum opacity count in window; prefer the center of the widest zero/min run
    let minVal = Infinity;
    for (let i = lo; i <= hi; i++) {
      if (counts[i] < minVal) minVal = counts[i];
    }

    let bestStart = ideal, bestEnd = ideal, bestLen = -1;
    let curStart = -1;
    for (let i = lo; i <= hi; i++) {
      if (counts[i] <= minVal + 2) {
        if (curStart === -1) curStart = i;
      } else if (curStart !== -1) {
        const len = i - curStart;
        if (len > bestLen) {
          bestLen = len;
          bestStart = curStart;
          bestEnd = i - 1;
        }
        curStart = -1;
      }
    }
    if (curStart !== -1) {
      const len = hi + 1 - curStart;
      if (len > bestLen) {
        bestLen = len;
        bestStart = curStart;
        bestEnd = hi;
      }
    }
    return Math.round((bestStart + bestEnd) / 2);
  };

  const xSplits = [0];
  const ySplits = [0];
  for (let k = 1; k < gridN; k++) {
    xSplits.push(findBestSplit(colCounts, width, Math.round((k * width) / gridN)));
    ySplits.push(findBestSplit(rowCounts, height, Math.round((k * height) / gridN)));
  }
  xSplits.push(width);
  ySplits.push(height);

  const cells = [];
  for (let r = 0; r < gridN; r++) {
    for (let c = 0; c < gridN; c++) {
      const left = xSplits[c];
      const top = ySplits[r];
      const w = xSplits[c + 1] - left;
      const h = ySplits[r + 1] - top;
      const cellBuf = await sharp(cutoutPngBuf)
        .extract({ left, top, width: w, height: h })
        .png()
        .toBuffer();
      cells.push(cellBuf);
    }
  }
  return cells;
}

async function finalizeIcon(cutoutPngBuf, outPath, { size, padding }) {
  const trimmed = await sharp(cutoutPngBuf).trim({ threshold: 10 }).toBuffer();
  const innerSize = Math.max(16, Math.round(size * (1 - padding * 2)));

  const fitted = await sharp(trimmed)
    .resize({
      width: innerSize,
      height: innerSize,
      fit: 'inside',
      kernel: sharp.kernel.lanczos3,
    })
    .toBuffer();

  const fittedMeta = await sharp(fitted).metadata();
  const left = Math.floor((size - fittedMeta.width) / 2);
  const top = Math.floor((size - fittedMeta.height) / 2);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: fitted, left, top }])
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(outPath);
}

async function callGeminiImage(apiKey, parts, { models, imageSize }) {
  let lastErr = null;
  for (const model of models) {
    const configs = imageSize
      ? [{ aspectRatio: '1:1', imageSize }, { aspectRatio: '1:1' }]
      : [{ aspectRatio: '1:1' }];

    for (const imageConfig of configs) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              responseModalities: ['IMAGE'],
              imageConfig,
            },
          }),
        });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(`${model} HTTP ${res.status}: ${txt.slice(0, 300)}`);
        }
        const data = await res.json();
        const candidateParts = data?.candidates?.[0]?.content?.parts || [];
        const imgPart = candidateParts.find((p) => p.inlineData?.data);
        if (!imgPart) {
          throw new Error(`${model} returned no image part`);
        }
        return { rawBuf: Buffer.from(imgPart.inlineData.data, 'base64'), model };
      } catch (err) {
        console.warn(`[warn] ${model} (${JSON.stringify(imageConfig)}): ${err.message}`);
        lastErr = err;
      }
    }
  }
  throw lastErr || new Error('All image generation attempts failed');
}

async function generateOne(apiKey, spec, opts) {
  const parts = [
    { inlineData: { mimeType: 'image/png', data: opts.styleRefB64 } },
  ];

  let hasSubjectRef = false;
  if (spec.subjectRef && fs.existsSync(path.resolve(spec.subjectRef)) && path.extname(spec.subjectRef).toLowerCase() !== '.svg') {
    parts.push({
      inlineData: { mimeType: 'image/png', data: await imageToBase64Png(path.resolve(spec.subjectRef)) },
    });
    hasSubjectRef = true;
  }

  parts.push({
    text: buildSinglePrompt({
      name: spec.name,
      category: spec.category,
      description: spec.description,
      hasSubjectRef,
    }),
  });

  const { rawBuf, model } = await callGeminiImage(apiKey, parts, { models: opts.models });
  if (opts.saveRaw) {
    const rawPath = spec.outPath.replace(/\.webp$/i, '.raw.png');
    fs.mkdirSync(path.dirname(rawPath), { recursive: true });
    fs.writeFileSync(rawPath, rawBuf);
  }

  const cutoutPng = await removeChromaBackground(rawBuf);
  await finalizeIcon(cutoutPng, spec.outPath, { size: opts.size, padding: opts.padding });
  const stat = fs.statSync(spec.outPath);
  console.log(`[ok]   ${spec.name} -> ${spec.outPath} via ${model} (${stat.size} bytes)`);
}

/**
 * Safety net for sliced high-res cells: if the model drew a faint border box or
 * slightly different magenta tint inside a cell, strip the outer 4px of its
 * opaque bounding box and re-run chroma-key removal using the cell's own corners.
 */
async function ensureCleanCellCutout(cellPngBuf) {
  const { data, info } = await sharp(cellPngBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 30) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX - minX < 20 || maxY - minY < 20) return cellPngBuf;

  const inset = Math.max(4, Math.round((maxX - minX) * 0.02));
  const pts = [
    [minX + inset, minY + inset],
    [maxX - inset, minY + inset],
    [minX + inset, maxY - inset],
    [maxX - inset, maxY - inset],
  ];
  let pinkCorners = 0;
  for (const [x, y] of pts) {
    const idx = (y * width + x) * 4;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
    if (a > 120 && (r - g) > 40 && (b - g) > 35 && r > 100 && b > 95) pinkCorners++;
  }
  if (pinkCorners < 2) return cellPngBuf;

  const cropped = await sharp(cellPngBuf)
    .extract({
      left: minX + inset,
      top: minY + inset,
      width: Math.max(16, (maxX - minX + 1) - inset * 2),
      height: Math.max(16, (maxY - minY + 1) - inset * 2),
    })
    .png()
    .toBuffer();
  return removeChromaBackground(cropped);
}

async function generateGridBatch(apiKey, batchIndex, gridN, batchSpecs, opts) {
  const parts = [
    { inlineData: { mimeType: 'image/png', data: opts.styleRefB64 } },
  ];

  const refSheetB64 = await buildSubjectRefSheet(gridN, batchSpecs);
  if (refSheetB64) {
    parts.push({ inlineData: { mimeType: 'image/png', data: refSheetB64 } });
  }
  parts.push({ text: buildGridPrompt(gridN, batchSpecs, Boolean(refSheetB64)) });

  const { rawBuf, model } = await callGeminiImage(apiKey, parts, {
    models: opts.models,
    imageSize: gridN >= 3 ? '2K' : undefined,
  });

  if (opts.saveRaw) {
    const rawDir = path.dirname(batchSpecs[0].outPath);
    fs.mkdirSync(rawDir, { recursive: true });
    fs.writeFileSync(path.join(rawDir, `_sheet_${batchIndex + 1}.raw.png`), rawBuf);
  }

  const meta = await sharp(rawBuf).metadata();
  console.log(`[sheet ${batchIndex + 1}] ${meta.width}x${meta.height} via ${model} -> slicing ${batchSpecs.length} icons...`);

  const cutoutPng = await removeChromaBackground(rawBuf);
  const cells = await sliceGridCutout(cutoutPng, gridN);

  for (let i = 0; i < batchSpecs.length; i++) {
    const spec = batchSpecs[i];
    const cleanCell = await ensureCleanCellCutout(cells[i]);
    await finalizeIcon(cleanCell, spec.outPath, { size: opts.size, padding: opts.padding });
    const stat = fs.statSync(spec.outPath);
    console.log(`  [ok] ${spec.name} -> ${spec.outPath} (${stat.size} bytes)`);
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const apiKey = loadApiKey();
  const models = args.model ? [args.model, ...DEFAULT_MODELS.filter((m) => m !== args.model)] : DEFAULT_MODELS;
  const opts = { ...args, models };

  if (!fs.existsSync(path.resolve(opts.styleRef))) {
    throw new Error(`Style reference not found: ${opts.styleRef}`);
  }
  opts.styleRefB64 = await imageToBase64Png(path.resolve(opts.styleRef));

  const allSpecs = [];
  const seenOut = new Set();
  if (args.fromJsons.length > 0) {
    for (const jf of args.fromJsons) {
      const jsonPath = path.resolve(jf);
      const items = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      if (!Array.isArray(items)) throw new Error(`${jf} must contain a JSON array`);
      const inferredCategory = path.basename(jsonPath, '.json');

      for (const item of items) {
        if (!item.icon) continue;
        const relIcon = item.icon.replace(/^\/+/, '');
        const existingPath = path.resolve('public', relIcon);
        const relDir = path.dirname(relIcon).replace(/^icons[\\/]?/, '');
        const iconFolder = relDir.split(/[\\/]/)[0];
        const baseName = path.basename(relIcon).replace(/\.(png|svg|jpg|jpeg)$/i, '.webp');
        const outPath = args.inPlace
          ? path.resolve('public', relIcon.replace(/\.(png|svg|jpg|jpeg)$/i, '.webp'))
          : path.resolve(args.outDir || 'scratch/icon-pilot', relDir, baseName);

        if (seenOut.has(outPath)) continue;
        if (args.skipTransparent && await hasTransparentCorners(existingPath)) {
          console.log(`[skip-transp] ${item.name} (${relIcon})`);
          continue;
        }
        if (fs.existsSync(outPath) && !args.force) {
          console.log(`[skip-exists] ${item.name} -> ${outPath}`);
          continue;
        }

        seenOut.add(outPath);
        const resolvedCategory =
          args.category ||
          (CATEGORY_FRAMING[item.slot] ? item.slot : null) ||
          (CATEGORY_FRAMING[iconFolder] ? iconFolder : null) ||
          inferredCategory;

        allSpecs.push({
          name: item.name,
          category: resolvedCategory,
          description: item.artPrompt || item.description || '',
          subjectRef: (!args.noSubjectRef && fs.existsSync(existingPath)) ? existingPath : null,
          outPath,
        });
      }
    }
  } else {
    if (!args.name || !args.out) {
      console.error('Provide either --from-json <file[,file2]> or (--name <name> --out <path>).');
      process.exit(1);
    }
    allSpecs.push({
      name: args.name,
      category: args.category || 'default',
      description: args.desc || '',
      subjectRef: args.ref ? path.resolve(args.ref) : null,
      outPath: path.resolve(args.out),
    });
  }

  if (allSpecs.length === 0) {
    console.log('Nothing to generate.');
    return;
  }

  if (args.grid > 1) {
    const perSheet = args.grid * args.grid;
    const sheetCount = Math.ceil(allSpecs.length / perSheet);
    console.log(`Generating ${allSpecs.length} icon(s) in ${sheetCount} ${args.grid}x${args.grid} sheet(s) [size=${args.size}x${args.size}]...`);
    for (let b = 0; b < sheetCount; b++) {
      const batch = allSpecs.slice(b * perSheet, (b + 1) * perSheet);
      await generateGridBatch(apiKey, b, args.grid, batch, opts);
    }
  } else {
    console.log(`Generating ${allSpecs.length} icon(s) individually [size=${args.size}x${args.size}]...`);
    for (const spec of allSpecs) {
      await generateOne(apiKey, spec, opts);
    }
  }
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
