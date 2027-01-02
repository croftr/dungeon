#!/usr/bin/env node
/**
 * Generate the animated Crypt Mummy via Meshy AI:
 *   1. Text-to-3D Preview (A-pose towering, hunched linen-wrapped undead figure)
 *   2. Text-to-3D Refine (PBR textures: yellowed fraying linen + glowing amber-red eyes)
 *   3. Auto-Rigging (/v1/rigging, height_meters: 2.15)
 *   4. Animations (/v1/animations):
 *        - idle (0: Idle)
 *        - combat-idle (89: Combat Idel)
 *        - walking (112: Frankenstein Walk)
 *        - slam-attack (214: Punch Forward with Both Fists)
 *        - double-strike (198: Punch Combo)
 *        - plague-slam (127: Charged Ground Slam)
 *        - getting-hit (178: Hit Reaction)
 *        - dead (189: Dying Backwards)
 *
 * Outputs raw GLBs into public/monsters/crypt-mummy/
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
const OUT_DIR = path.resolve('public/monsters/crypt-mummy');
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
    console.log('1/4 Creating preview task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'preview',
        prompt: 'Full-body dark fantasy towering undead mummy standing on two legs in clean A-pose, tall gaunt broad-shouldered figure with a slightly hunched predatory posture, wrapped tightly from head to toe in layered aged yellowed fraying linen bandages with ragged cloth strips clinging to the torso and limbs, face completely swathed in taut weathered cloth with deep shadowed eye slits revealing two small glowing amber-red pinprick eyes peering out from behind the wrappings, empty bandaged hands with long bony fingers angled cleanly outward away from the body, tattered burial shroud around the waist with a corroded bronze funerary seal, game-ready dark fantasy dungeon RPG monster character, realistic weathered cloth sculpture, clean silhouette',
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
    console.log('2/4 Creating refine task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'refine',
        preview_task_id: state.previewId,
        enable_pbr: true,
        texture_prompt: 'Gritty dark fantasy dungeon RPG PBR texture, heavily aged yellowed parchment-colored burial linen bandages with frayed edges, woven cloth texture, grave dirt, dried ochre and dark brown decay stains, deep shadowed creases between overlapping wrappings, dark hollow eye slits with two tiny fiercely glowing amber-red pinprick lights peering out from behind the head cloth, blackened desiccated flesh barely visible through small worn gaps at the knuckles, tarnished verdigris bronze funerary seal at the waist, atmospheric ancient tomb lighting',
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
    console.log('3/4 Creating rigging task...');
    const res = await apiFetch('/v1/rigging', {
      method: 'POST',
      body: JSON.stringify({
        input_task_id: state.refineId,
        height_meters: 2.15,
      }),
    });
    state.rigId = res.result;
    saveState();
  }
  await poll(`/v1/rigging/${state.rigId}`, 'rigging');

  // 4. Animations
  const animSpecs = [
    { key: 'idle', action_id: 0, file: 'idle.glb' },
    { key: 'combatIdle', action_id: 89, file: 'combat-idle.glb' },
    { key: 'walking', action_id: 112, file: 'walking.glb' },
    { key: 'slamAttack', action_id: 214, file: 'slam-attack.glb' },
    { key: 'doubleStrike', action_id: 198, file: 'double-strike.glb' },
    { key: 'plagueSlam', action_id: 127, file: 'plague-slam.glb' },
    { key: 'hit', action_id: 178, file: 'getting-hit.glb' },
    { key: 'dead', action_id: 189, file: 'dead.glb' },
  ];

  state.animIds = state.animIds || {};
  for (const spec of animSpecs) {
    if (!state.animIds[spec.key]) {
      console.log(`4/4 Creating animation task: ${spec.key} (action_id=${spec.action_id})...`);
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

  console.log('All Crypt Mummy GLBs downloaded successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
