/**
 * scripts/generate-pbr-maps.mjs
 *
 * Generates seamless (toroidal-wrapped) PBR companion maps (Normal, Roughness, AO)
 * directly from every dungeon surface texture in `public/textures/*.webp`
 * (skipping `detail-atlas*` decals) so every level and themed zone in the game
 * (stone, ogre, fungus, swamp, ice, flame, demon, crow, arena, bridges) gets
 * pixel-aligned 3D surface relief and specular lighting.
 */
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

const TEX_DIR = path.resolve('public/textures');
const OUT_DIR = path.resolve('public/textures/pbr');

function wrapIdx(i, n) {
  const m = i % n;
  return m < 0 ? m + n : m;
}

/** Separable toroidal box/Gaussian approximation blur on a Float32Array (W x H) */
function blurToroidal(src, W, H, radius, passes = 2) {
  let cur = Float32Array.from(src);
  const tmp = new Float32Array(W * H);

  for (let p = 0; p < passes; p++) {
    const diam = radius * 2 + 1;
    const inv = 1 / diam;

    for (let y = 0; y < H; y++) {
      const rowOff = y * W;
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += cur[rowOff + wrapIdx(k, W)];
      }
      for (let x = 0; x < W; x++) {
        tmp[rowOff + x] = sum * inv;
        sum -= cur[rowOff + wrapIdx(x - radius, W)];
        sum += cur[rowOff + wrapIdx(x + radius + 1, W)];
      }
    }

    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += tmp[wrapIdx(k, H) * W + x];
      }
      for (let y = 0; y < H; y++) {
        cur[y * W + x] = sum * inv;
        sum -= tmp[wrapIdx(y - radius, H) * W + x];
        sum += tmp[wrapIdx(y + radius + 1, H) * W + x];
      }
    }
  }
  return cur;
}

/** Compute tangent-space normal RGB buffer from a Float32Array heightfield */
function heightToNormalRgb(height, W, H, strength = 7.5) {
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    const ym = wrapIdx(y - 1, H) * W;
    const y0 = y * W;
    const yp = wrapIdx(y + 1, H) * W;
    for (let x = 0; x < W; x++) {
      const xm = wrapIdx(x - 1, W);
      const xp = wrapIdx(x + 1, W);

      const tl = height[ym + xm], tc = height[ym + x], tr = height[ym + xp];
      const ml = height[y0 + xm],                      mr = height[y0 + xp];
      const bl = height[yp + xm], bc = height[yp + x], br = height[yp + xp];

      const dX = ((3 * tr + 10 * mr + 3 * br) - (3 * tl + 10 * ml + 3 * bl)) / 32;
      const dY = ((3 * bl + 10 * bc + 3 * br) - (3 * tl + 10 * tc + 3 * tr)) / 32;

      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      const idx = (y0 + x) * 3;
      out[idx]     = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
    }
  }
  return out;
}

async function bakePbrFromDiffuse(inputFile, baseName) {
  const meta = await sharp(inputFile).metadata();
  const aspect = (meta.width && meta.height) ? meta.width / meta.height : 1;
  const sizeW = 1024;
  const sizeH = aspect > 1.5 ? 512 : 1024;

  // Tune surface wetness / normal depth by material theme
  const lower = baseName.toLowerCase();
  const isIcyOrWet = lower.includes('ice') || lower.includes('wet') || lower.includes('swamp') || lower.includes('slime') || lower.includes('water') || lower.includes('drip');
  const wetness = isIcyOrWet ? 0.20 : lower.includes('ceiling') ? 0.44 : lower.includes('floor') ? 0.32 : 0.36;
  const normalStrength = lower.includes('ceiling') ? 7.0 : 8.2;

  const { data, info } = await sharp(inputFile)
    .resize(sizeW, sizeH, { fit: 'fill', kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width, H = info.height;
  const lum = new Float32Array(W * H);
  const greenMoss = new Float32Array(W * H);

  for (let i = 0; i < W * H; i++) {
    const r = data[i * 3] / 255;
    const g = data[i * 3 + 1] / 255;
    const b = data[i * 3 + 2] / 255;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = Math.pow(l, 0.75);
    greenMoss[i] = Math.max(0, g - (r * 0.55 + b * 0.45));
  }

  const fine      = blurToroidal(lum, W, H, 1, 1);
  const med       = blurToroidal(lum, W, H, 4, 2);
  const broad     = blurToroidal(lum, W, H, 14, 2);
  const veryBroad = blurToroidal(lum, W, H, 32, 2);

  const height = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const micro  = (lum[i] - fine[i]) * 0.35;
    const bevel  = (fine[i] - med[i]) * 0.65;
    const block  = (med[i] - veryBroad[i]) * 0.95;
    const groove = broad[i] * 0.55;
    height[i] = groove + block + bevel + micro;
  }

  const normalBuf = heightToNormalRgb(height, W, H, normalStrength);
  const aoBuf = Buffer.alloc(W * H * 3);
  const roughBuf = Buffer.alloc(W * H * 3);

  for (let i = 0; i < W * H; i++) {
    const cavity = height[i] - (veryBroad[i] * 0.55);
    const mortarDark = Math.min(1, lum[i] * 2.4);
    const ao = Math.max(0.18, Math.min(1.0, 0.72 + cavity * 1.45)) * (0.45 + 0.55 * mortarDark);
    const aoByte = Math.round(ao * 255);

    const microVar = Math.abs(lum[i] - fine[i]);
    const isCrevice = 1 - mortarDark;
    const mossRough = isIcyOrWet ? 0 : Math.min(1, greenMoss[i] * 6.0) * 0.35;
    let rough = wetness + (1 - lum[i]) * 0.40 + isCrevice * 0.32 + mossRough + microVar * 0.42;
    rough = Math.max(0.16, Math.min(0.97, rough));
    const roughByte = Math.round(rough * 255);

    const idx = i * 3;
    aoBuf[idx] = aoBuf[idx + 1] = aoBuf[idx + 2] = aoByte;
    roughBuf[idx] = roughBuf[idx + 1] = roughBuf[idx + 2] = roughByte;
  }

  await Promise.all([
    sharp(normalBuf, { raw: { width: W, height: H, channels: 3 } })
      .webp({ quality: 86 })
      .toFile(path.join(OUT_DIR, `${baseName}-normal.webp`)),
    sharp(roughBuf, { raw: { width: W, height: H, channels: 3 } })
      .webp({ quality: 82 })
      .toFile(path.join(OUT_DIR, `${baseName}-roughness.webp`)),
    sharp(aoBuf, { raw: { width: W, height: H, channels: 3 } })
      .webp({ quality: 82 })
      .toFile(path.join(OUT_DIR, `${baseName}-ao.webp`)),
  ]);
  console.log(`Generated PBR maps for ${baseName} (${W}x${H})`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const entries = await fs.readdir(TEX_DIR, { withFileTypes: true });
  const filters = process.argv.slice(2).map((s) => s.toLowerCase());
  const texFiles = entries
    .filter((e) => e.isFile() && e.name.endsWith('.webp') && !e.name.startsWith('detail-atlas'))
    .map((e) => e.name)
    .filter((name) => filters.length === 0 || filters.some((f) => name.toLowerCase().includes(f)));

  // Process in batches of 4 so CPU/memory stay fast and bounded
  for (let i = 0; i < texFiles.length; i += 4) {
    const chunk = texFiles.slice(i, i + 4);
    await Promise.all(
      chunk.map((file) => {
        const baseName = file.replace(/\.webp$/i, '');
        return bakePbrFromDiffuse(path.join(TEX_DIR, file), baseName);
      })
    );
  }
  console.log(`Done! Generated PBR sets for ${texFiles.length} dungeon surface textures.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
