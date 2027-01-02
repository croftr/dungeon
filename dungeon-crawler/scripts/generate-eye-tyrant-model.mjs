#!/usr/bin/env node
/**
 * Generate the Eye-Tyrant (Beholder) 3D model via Meshy AI:
 *   1. Text-to-3D Preview (floating spherical aberration with huge central eye,
 *      fanged maw, and crown of writhing eye stalks)
 *   2. Text-to-3D Refine (gritty dark-fantasy PBR textures)
 *
 * Outputs raw GLB into public/monsters/eye-tyrant/idle.glb.
 * (Run WebP + Draco compression afterwards per docs/monster-asset-guide.md.)
 *
 * Note: Because a floating spherical Beholder has no biped/quadruped skeleton,
 * animation is driven at runtime by the dedicated GPU vertex-shader + procedural
 * pipeline (`proceduralAnim: "beholder"` in src/monster.js), which animates each
 * eye stalk independently, levitates/sways the body, and fires colored eye beams.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadApiKey() {
  if (process.env.MESHY_API_KEY) return process.env.MESHY_API_KEY.trim();
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const text = fs.readFileSync(envPath, 'utf8');
    const m = text.match(/^\s*MESHY_API_KEY\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^['"]|['"]$/g, '').trim();
  }
  throw new Error('MESHY_API_KEY not found in environment or .env.local');
}

const KEY = loadApiKey();
const API_BASE = 'https://api.meshy.ai/openapi';
const OUT_DIR = path.resolve('public/monsters/eye-tyrant');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function apiFetch(endpoint, opts = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${KEY}`,
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  if (!res.ok) {
    throw new Error(`Meshy API ${endpoint} failed (${res.status}): ${text}`);
  }
  return json ?? text;
}

async function poll(endpoint, label) {
  for (;;) {
    const task = await apiFetch(endpoint);
    const pct = task.progress ?? 0;
    console.log(`[${label}] status=${task.status} progress=${pct}%`);
    if (task.status === 'SUCCEEDED') return task;
    if (task.status === 'FAILED' || task.status === 'EXPIRED' || task.status === 'CANCELED') {
      throw new Error(`Meshy ${label} failed (${task.status}): ${JSON.stringify(task.task_error || task)}`);
    }
    await new Promise(r => setTimeout(r, 5000));
  }
}

async function downloadFile(url, outFile) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url} (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outFile, buf);
  console.log(`[saved] ${path.relative(process.cwd(), outFile)} (${(buf.length / 1024).toFixed(1)} KB)`);
}

async function main() {
  const stateFile = path.join(OUT_DIR, '.meshy-state.json');
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
  const saveState = () => fs.writeFileSync(stateFile, JSON.stringify(state, null, 2));

  // 1. Preview
  if (!state.previewId) {
    console.log('1/2 Creating preview task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'preview',
        prompt: 'Classic dark fantasy RPG Eye-Tyrant Beholder monster, massive floating bulbous spherical aberration with no legs and no base, giant menacing central cyclopean eyeball with heavy brow ridges in the center of its face, wide gaping jagged fanged maw directly below the central eye, thick organic armored chitinous hide with bony ridges, radial crown of eight long distinct sinuous fleshy eye stalks sprouting from the top and upper sides curving outward and forward each ending in a distinct smaller glowing eyeball, symmetrical threatening front-facing silhouette, game-ready dungeon crawler monster, stylized realistic dark fantasy, clean geometry',
        ai_model: 'latest',
        topology: 'triangle',
        target_polycount: 20000,
        should_remesh: true,
      }),
    });
    state.previewId = res.result;
    saveState();
  }
  await poll(`/v2/text-to-3d/${state.previewId}`, 'preview');

  // 2. Refine
  if (!state.refineId) {
    console.log('2/2 Creating refine task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'refine',
        preview_task_id: state.previewId,
        enable_pbr: true,
        texture_prompt: 'Gritty dark fantasy dungeon RPG PBR texture, bruised deep violet and crimson-veined armoured leathery aberration hide with dark chitinous ridges, huge glossy golden-amber central cyclopean eye with vertical slit pupil and bloodshot sclera, yellowed jagged fangs and dark wet gums in the gaping maw, smaller eyeballs on the eight writhing eye stalks glowing softly in distinct eldritch hues of indigo, violet, electric cyan, and toxic emerald, medieval dungeon lighting',
      }),
    });
    state.refineId = res.result;
    saveState();
  }
  const refined = await poll(`/v2/text-to-3d/${state.refineId}`, 'refine');
  const outFile = path.join(OUT_DIR, 'idle.glb');
  if (!refined.model_urls?.glb) {
    throw new Error(`No GLB URL in refine response: ${JSON.stringify(refined)}`);
  }
  await downloadFile(refined.model_urls.glb, outFile);

  // Clean up state file per monster-creation skill
  if (fs.existsSync(stateFile)) fs.unlinkSync(stateFile);
  console.log('Eye-Tyrant GLB downloaded successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
