#!/usr/bin/env node
/**
 * Generate the animated Crow Familiar (Summoned Crow replacement) via Meshy AI:
 *   1. Text-to-3D Preview (impish hunched bipedal corvid shadow-familiar matching the Corvid Wizard)
 *   2. Text-to-3D Refine (PBR textures: glossy indigo-black feathers, cracked bone beak mask, amber eyes)
 *   3. Auto-Rigging (/v1/rigging) -> rigged model + walking.glb (height 1.05m)
 *   4. Animations (/v1/animations):
 *        - idle (11: Idle 1)
 *        - combat-idle (89: Combat Idel)
 *        - attack1 (4: Attack)
 *        - attack2 (92: Double Combo Attack)
 *        - attack3 (86: Jump Attack)
 *        - getting-hit (178: Hit Reaction)
 *        - dead (8: Dead)
 *
 * Outputs raw GLBs into public/monsters/crow-familiar/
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
const OUT_DIR = path.resolve('public/monsters/crow-familiar');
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
    console.log(`[crow-familiar:${label}] status=${task.status} progress=${pct}%`);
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
    console.log('1/4 Creating Crow Familiar preview task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'preview',
        prompt: 'Full-body dark fantasy arcane crow familiar imp standing upright on two clawed avian legs in clean A-pose, small wiry humanoid corvid creature serving a dark crow wizard, covered in glossy indigo-black raven feathers with a ragged feathered shoulder mantle and short feathered tail, wearing a cracked pale curved bone crow-skull beak mask with glowing amber eyes, thin feathered arms ending in sharp black taloned claws with BOTH HANDS COMPLETELY EMPTY and angled cleanly away from torso, tiny brass arcane bell charm tied around its neck with a dark cord, game-ready RPG summoned monster familiar, stylized realistic dark fantasy, crisp silhouette',
        ai_model: 'latest',
        topology: 'triangle',
        target_polycount: 20000,
        should_remesh: true,
        pose_mode: 'a-pose',
      }),
    });
    state.previewId = res.result;
    saveState();
  }
  await poll(`/v2/text-to-3d/${state.previewId}`, 'preview');

  // 2. Refine
  if (!state.refineId) {
    console.log('2/4 Creating Crow Familiar refine task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'refine',
        preview_task_id: state.previewId,
        enable_pbr: true,
        texture_prompt: 'Gritty dark fantasy dungeon RPG PBR texture, glossy iridescent indigo-black raven feathers with midnight-blue sheen, weathered cracked ivory bone crow-skull beak mask with glowing ember-amber eye sockets, dark obsidian-black talons and scaly bird legs, ragged charcoal-indigo cloth wrap and tarnished bronze arcane charm at the neck, dark dungeon lighting',
      }),
    });
    state.refineId = res.result;
    saveState();
  }
  const refined = await poll(`/v2/text-to-3d/${state.refineId}`, 'refine');
  if (refined.model_urls?.glb && !fs.existsSync(path.join(OUT_DIR, 'base.glb'))) {
    await downloadFile(refined.model_urls.glb, path.join(OUT_DIR, 'base.glb'));
  }

  // 3. Auto-Rigging
  if (!state.rigId) {
    console.log('3/4 Creating Crow Familiar rigging task...');
    const res = await apiFetch('/v1/rigging', {
      method: 'POST',
      body: JSON.stringify({
        input_task_id: state.refineId,
        height_meters: 1.05,
      }),
    });
    state.rigId = res.result;
    saveState();
  }
  const rigged = await poll(`/v1/rigging/${state.rigId}`, 'rigging');

  const basicAnims = rigged.result?.basic_animations || {};
  const walkUrl = basicAnims.walking_glb_url || basicAnims.running_glb_url;
  if (walkUrl && !fs.existsSync(path.join(OUT_DIR, 'walking.glb'))) {
    await downloadFile(walkUrl, path.join(OUT_DIR, 'walking.glb'));
  }

  // 4. Animations
  const animSpecs = [
    { key: 'idle', action_id: 11, file: 'idle.glb' },
    { key: 'combatIdle', action_id: 89, file: 'combat-idle.glb' },
    { key: 'attack1', action_id: 4, file: 'attack1.glb' },
    { key: 'attack2', action_id: 92, file: 'attack2.glb' },
    { key: 'attack3', action_id: 86, file: 'attack3.glb' },
    { key: 'hit', action_id: 178, file: 'getting-hit.glb' },
    { key: 'dead', action_id: 8, file: 'dead.glb' },
  ];

  state.animIds = state.animIds || {};
  for (const spec of animSpecs) {
    if (!state.animIds[spec.key]) {
      console.log(`4/4 Creating Crow Familiar animation: ${spec.key} (action_id=${spec.action_id})...`);
      const res = await apiFetch('/v1/animations', {
        method: 'POST',
        body: JSON.stringify({
          rig_task_id: state.rigId,
          action_id: spec.action_id,
        }),
      });
      state.animIds[spec.key] = res.result;
      saveState();
    }
  }

  for (const spec of animSpecs) {
    const outFile = path.join(OUT_DIR, spec.file);
    if (fs.existsSync(outFile) && !process.argv.includes('--force')) {
      console.log(`[skip] ${spec.file} already exists`);
      continue;
    }
    const task = await poll(`/v1/animations/${state.animIds[spec.key]}`, `anim:${spec.key}`);
    const url = task.result?.animation_glb_url || task.model_urls?.glb;
    if (!url) {
      throw new Error(`No GLB URL for ${spec.key}: ${JSON.stringify(task)}`);
    }
    await downloadFile(url, outFile);
  }

  console.log('All Crow Familiar GLBs downloaded successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
