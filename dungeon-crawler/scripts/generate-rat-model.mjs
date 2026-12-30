#!/usr/bin/env node
/**
 * Generate the Dungeon Rat 3D model via Meshy AI:
 *   1. Text-to-3D Preview (standing on all four legs, clean silhouette)
 *   2. Text-to-3D Refine (PBR textures)
 *   3. Try Quadruped Auto-Rigging (/v1/rigging with animation_type="quadruped").
 *      If quadruped rigging succeeds, save idle.glb (rigged) + walking.glb (running/walking).
 *      If quadruped rigging fails (e.g. legs too short for quadruped rig), fall back cleanly
 *      to idle.glb = refined textured mesh (which uses procedural rat scurrying animation).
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
const OUT_DIR = path.resolve('public/monsters/rat');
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
    console.log('1/3 Creating rat preview task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'preview',
        prompt: 'Full-body dark fantasy dungeon rat standing squarely on all four distinct legs in neutral quadruped pose, scruffy dark grey-brown fur, pointed snout, rounded ears, beady eyes, long bare scaly tail extending straight behind, game-ready RPG critter, stylized realistic dark fantasy, clean geometry',
        ai_model: 'meshy-6-lite',
        topology: 'triangle',
        target_polycount: 10000,
        should_remesh: true,
      }),
    });
    state.previewId = res.result;
    saveState();
  }
  await poll(`/v2/text-to-3d/${state.previewId}`, 'preview');

  // 2. Refine
  if (!state.refineId) {
    console.log('2/3 Creating rat refine task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'refine',
        preview_task_id: state.previewId,
        enable_pbr: true,
        texture_prompt: 'Gritty dark fantasy dungeon rat texture, matted dusty brown-grey fur, pinkish-grey nose, ears and scaly tail, tiny dark glossy eyes, medieval dungeon lighting',
      }),
    });
    state.refineId = res.result;
    saveState();
  }
  const refined = await poll(`/v2/text-to-3d/${state.refineId}`, 'refine');
  const refinedUrl = refined.model_urls?.glb;
  if (!refinedUrl) throw new Error('No GLB URL in refined rat task');
  await downloadFile(refinedUrl, path.join(OUT_DIR, 'idle.glb'));

  // 3. Try quadruped rigging (optional enhancement — fall back cleanly if unsupported)
  try {
    if (!state.rigId) {
      console.log('3/3 Attempting quadruped auto-rigging...');
      const res = await apiFetch('/v1/rigging', {
        method: 'POST',
        body: JSON.stringify({
          input_task_id: state.refineId,
          animation_type: 'quadruped',
          height_meters: 0.35,
        }),
      });
      state.rigId = res.result;
      saveState();
    }
    const rigged = await poll(`/v1/rigging/${state.rigId}`, 'rigging');
    const basicAnims = rigged.result?.basic_animations || {};
    const runUrl = basicAnims.running_glb_url || basicAnims.walking_glb_url;
    if (runUrl) {
      await downloadFile(runUrl, path.join(OUT_DIR, 'walking.glb'));
      console.log('Quadruped rigging succeeded! Downloaded walking.glb.');
    }
    if (rigged.result?.rigged_character_glb_url) {
      await downloadFile(rigged.result.rigged_character_glb_url, path.join(OUT_DIR, 'idle.glb'));
    }
  } catch (err) {
    console.warn('Quadruped rigging skipped/failed (falling back to procedural scurrying):', err.message);
  }

  console.log('Rat 3D model generation complete!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
