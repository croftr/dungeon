#!/usr/bin/env node
/**
 * Generate the Puffball (Spore-Pod) 3D model via Meshy AI:
 *   1. Text-to-3D Preview (plump speckled mushroom on a thick fleshy stalk)
 *   2. Text-to-3D Refine (gritty dark-fantasy PBR textures)
 *
 * Outputs raw GLB into public/monsters/puffball/idle.glb.
 * (Run WebP + Draco compression afterwards per docs/monster-asset-guide.md.)
 *
 * Animation is driven at runtime by the GPU vertex-shader + procedural pipeline
 * (`proceduralAnim: "puffball"` in src/monster.js), which gently bobs/sways the
 * mushroom on its stalk and telegraphs a dramatic inhale/swell frame before
 * bursting a cloud of toxic spores.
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
const OUT_DIR = path.resolve('public/monsters/puffball');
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
        prompt: 'Classic dark fantasy dungeon RPG Puffball Spore-Pod monster, a plump bulbous oversized poisonous mushroom standing upright on a thick stout fleshy stalk with short gnarled fungal roots at the base, no legs, no arms, no face, large round dome-shaped cap covered in raised organic warty speckles and swollen crater-like spore vents around the cap rim, thick ribbed gills tucked underneath the cap, menacing living fungus silhouette, symmetrical upright posture resting cleanly on the ground plane, game-ready dungeon crawler monster, stylized realistic dark fantasy, clean geometry',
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
        texture_prompt: 'Gritty dark fantasy dungeon RPG PBR texture, plump toxic crimson-red mushroom cap speckled with raised ivory-white warts and bilious yellow-green spore pustules, faint sickly chartreuse-yellow dust around the swollen spore vents, thick bruised cream-and-ochre mottled fleshy stalk with damp fibrous roots and dark cavern moss at the base, realistic damp organic fungal matte sheen, medieval dungeon lighting',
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
  console.log('Puffball GLB downloaded successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
