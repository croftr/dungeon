#!/usr/bin/env node
/**
 * generate-icon.mjs
 *
 * Generates unified dark-fantasy RPG inventory icons matching the house style
 * (anchored to public/icons/weapons/goblin_club.webp) with clean transparent
 * cutouts, zero baked-in borders/backgrounds, consistent framing, and WebP output.
 *
 * Usage:
 *   # Batch from an item data JSON (outputs to a staging dir by default, or --in-place)
 *   node scripts/generate-icon.mjs --from-json src/data/items/belt.json --out-dir scratch/belt-pilot
 *
 *   # Single icon
 *   node scripts/generate-icon.mjs \
 *     --name "Leather Belt" \
 *     --category belt \
 *     --desc "A plain leather belt with iron buckle." \
 *     --ref public/icons/belt/leather_belt.webp \
 *     --out scratch/belt-pilot/leather_belt.webp
 *
 * Options:
 *   --style-ref <path>   Golden style reference (default: public/icons/weapons/goblin_club.webp)
 *   --size <px>          Output square size in px (default: 128)
 *   --padding <0..0.3>   Transparent margin ratio on each side (default: 0.08)
 *   --force              Overwrite existing output files
 *   --save-raw           Also save the raw pre-cutout PNG alongside output for debugging
 *   --in-place           (with --from-json) Write directly to public/<item.icon>
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const DEFAULT_STYLE_REF = 'public/icons/weapons/goblin_club.webp';
const MODELS = [
  'gemini-3-pro-image-preview',
  'gemini-2.5-flash-image',
];

// Category-specific framing & orientation rules for visual cohesion
const CATEGORY_FRAMING = {
  belt: '3/4 slightly elevated front view of the belt coiled in a natural circular/oval waist loop, resting freely in mid-air with NO display stand, NO mannequin, and NO surface beneath it. Buckle centered slightly toward the front-left or front.',
  weapons: 'Clean 45-degree diagonal orientation from bottom-left (handle/grip) to top-right (blade/head/tip), floating freely with no ground shadow.',
  ammo: 'Clean 45-degree diagonal bundle of arrows or bolts from bottom-left (fletching) to top-right (arrowheads), bound neatly with a leather strap.',
  chest: 'Front-facing slightly 3/4 heroic view of the chest armor/tunic shaped as if worn on an invisible torso, no mannequin or stand.',
  head: 'Slight 3/4 front view of the helmet, hood, or circlet facing gently to the right, floating freely with no mannequin or stand.',
  hands: 'Paired gauntlets or gloves angled neatly side-by-side in a dynamic slight 3/4 view.',
  feet: 'Paired boots angled neatly in a slight 3/4 view, one slightly forward of the other.',
  legs: 'Front-facing slightly 3/4 view of the greaves or trousers shaped as if worn, no mannequin.',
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
    force: false,
    saveRaw: false,
    inPlace: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--force') args.force = true;
    else if (k === '--save-raw') args.saveRaw = true;
    else if (k === '--in-place') args.inPlace = true;
    else if (k === '--from-json') args.fromJson = argv[++i];
    else if (k === '--out-dir') args.outDir = argv[++i];
    else if (k === '--out') args.out = argv[++i];
    else if (k === '--name') args.name = argv[++i];
    else if (k === '--category') args.category = argv[++i];
    else if (k === '--desc') args.desc = argv[++i];
    else if (k === '--ref') args.ref = argv[++i];
    else if (k === '--style-ref') args.styleRef = argv[++i];
    else if (k === '--size') args.size = parseInt(argv[++i], 10);
    else if (k === '--padding') args.padding = parseFloat(argv[++i]);
    else throw new Error(`Unknown argument: ${k}`);
  }
  return args;
}

function buildPrompt({ name, category, description, hasSubjectRef }) {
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

async function imageToBase64Png(filePath) {
  const buf = await sharp(filePath).png().toBuffer();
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

  // Sample 4 corners (5x5 patch average) to determine actual background color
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

  // Euclidean RGB distance to sampled background
  const distBg = (idx) => {
    const dr = data[idx] - bgR;
    const dg = data[idx + 1] - bgG;
    const db = data[idx + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  // Flood-fill mask from all 4 borders
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total); // 1 = exterior background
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

  // Also punch out enclosed pure-magenta holes (strict check so dark-fantasy colors are untouched)
  const isPureMagenta = (idx) => {
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    return distBg(idx) <= 75 && (r - g) > 100 && (b - g) > 100;
  };

  for (let p = 0; p < total; p++) {
    if (!bgMask[p] && isPureMagenta(p * channels)) {
      bgMask[p] = 1;
    }
  }

  // Build distance-from-background band (2px edge zone) for soft alpha & despill
  const edgeBand = new Uint8Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (bgMask[p]) continue;
      let nearBg = false;
      for (let dy = -2; dy <= 2 && !nearBg; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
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
      out[idx] = 0;
      out[idx + 1] = 0;
      out[idx + 2] = 0;
      out[idx + 3] = 0;
      continue;
    }

    if (edgeBand[p]) {
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const d = distBg(idx);

      if (d < T_SOFT) {
        // Compute soft alpha in [0, 1]
        const alpha = Math.max(0, Math.min(1, (d - T_HARD) / (T_SOFT - T_HARD)));
        if (alpha <= 0.02) {
          out[idx] = out[idx + 1] = out[idx + 2] = out[idx + 3] = 0;
          continue;
        }
        // Un-premultiply background color from edge pixel
        let nr = (r - (1 - alpha) * bgR) / alpha;
        let ng = (g - (1 - alpha) * bgG) / alpha;
        let nb = (b - (1 - alpha) * bgB) / alpha;
        nr = Math.max(0, Math.min(255, nr));
        ng = Math.max(0, Math.min(255, ng));
        nb = Math.max(0, Math.min(255, nb));

        // Magenta spill suppression: clamp R & B if both exceed G symmetrically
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
        // Still apply gentle magenta despill to edge pixels right next to background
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
 * Auto-trims transparent margins, fits inside (size * (1 - 2*padding)) preserving
 * aspect ratio, centers on a transparent square canvas, and encodes as WebP.
 */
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

async function generateOne(apiKey, spec, opts) {
  if (fs.existsSync(spec.outPath) && !opts.force) {
    console.log(`[skip] ${spec.name} -> ${spec.outPath} (already exists; use --force to overwrite)`);
    return;
  }

  const styleRefPath = path.resolve(opts.styleRef);
  if (!fs.existsSync(styleRefPath)) {
    throw new Error(`Style reference not found: ${styleRefPath}`);
  }

  const parts = [
    { inlineData: { mimeType: 'image/png', data: await imageToBase64Png(styleRefPath) } },
  ];

  let hasSubjectRef = false;
  if (spec.subjectRef && fs.existsSync(path.resolve(spec.subjectRef))) {
    parts.push({
      inlineData: { mimeType: 'image/png', data: await imageToBase64Png(path.resolve(spec.subjectRef)) },
    });
    hasSubjectRef = true;
  }

  const prompt = buildPrompt({
    name: spec.name,
    category: spec.category,
    description: spec.description,
    hasSubjectRef,
  });
  parts.push({ text: prompt });

  let lastErr = null;
  for (const model of MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: '1:1' },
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

      const rawBuf = Buffer.from(imgPart.inlineData.data, 'base64');
      if (opts.saveRaw) {
        const rawPath = spec.outPath.replace(/\.webp$/i, '.raw.png');
        fs.mkdirSync(path.dirname(rawPath), { recursive: true });
        fs.writeFileSync(rawPath, rawBuf);
      }

      const cutoutPng = await removeChromaBackground(rawBuf);
      await finalizeIcon(cutoutPng, spec.outPath, { size: opts.size, padding: opts.padding });
      const stat = fs.statSync(spec.outPath);
      console.log(`[ok]   ${spec.name} -> ${spec.outPath} via ${model} (${stat.size} bytes)`);
      return;
    } catch (err) {
      console.warn(`[warn] ${spec.name} with ${model}: ${err.message}`);
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to generate ${spec.name}`);
}

async function main() {
  const args = parseArgs(process.argv);
  const apiKey = loadApiKey();

  const specs = [];
  if (args.fromJson) {
    const jsonPath = path.resolve(args.fromJson);
    const items = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    if (!Array.isArray(items)) throw new Error(`${args.fromJson} must contain a JSON array`);
    const inferredCategory = path.basename(jsonPath, '.json');

    for (const item of items) {
      if (!item.icon) continue;
      const relIcon = item.icon.replace(/^\/+/, '');
      const existingPath = path.resolve('public', relIcon);
      const baseName = path.basename(relIcon).replace(/\.(png|svg|jpg|jpeg)$/i, '.webp');
      const outPath = args.inPlace
        ? path.resolve('public', relIcon.replace(/\.(png|svg|jpg|jpeg)$/i, '.webp'))
        : path.resolve(args.outDir || 'scratch/icon-pilot', baseName);

      specs.push({
        name: item.name,
        category: args.category || item.slot || inferredCategory,
        description: item.description || '',
        subjectRef: fs.existsSync(existingPath) ? existingPath : null,
        outPath,
      });
    }
  } else {
    if (!args.name || !args.out) {
      console.error('Provide either --from-json <file> or (--name <name> --out <path>).');
      process.exit(1);
    }
    specs.push({
      name: args.name,
      category: args.category || 'default',
      description: args.desc || '',
      subjectRef: args.ref || null,
      outPath: path.resolve(args.out),
    });
  }

  console.log(`Generating ${specs.length} icon(s) [size=${args.size}x${args.size}, style=${args.styleRef}]...`);
  for (const spec of specs) {
    await generateOne(apiKey, spec, args);
  }
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
