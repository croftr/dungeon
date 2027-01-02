#!/usr/bin/env node
/**
 * Generate the animated Blue Two-Headed Ogre boss via Meshy AI:
 *   1. Text-to-3D Preview (A-pose hulking blue-skinned two-headed ogre, hands empty)
 *   2. Text-to-3D Refine (gritty dark-fantasy PBR textures)
 *   3. Auto-Rigging (/v1/rigging, height_meters=2.2) -> rigged model + walking.glb
 *   4. Animations (/v1/animations) ->
 *        - idle (0: Idle)
 *        - combat-idle (89: Combat Idel)
 *        - club-smash (219: Right-hand Sword Slash)
 *        - double-smash (92: Double Combo Attack)
 *        - earthshaker-slam (242: Charged Slash)
 *        - getting-hit (178: Hit Reaction)
 *        - dead (8: Dead)
 *
 * Outputs raw GLBs into public/monsters/two-headed-ogre/.
 * Remember to measure swing peaks BEFORE WebP + Draco compression!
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
const OUT_DIR = path.resolve('public/monsters/two-headed-ogre');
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

  // 1. Preview (hands EMPTY for clean A-pose auto-rigging)
  if (!state.previewId) {
    console.log('1/4 Creating preview task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'preview',
        prompt: 'Full-body classic dark fantasy boss monster, hulking massive muscular blue-skinned two-headed ogre standing upright on two thick legs in clean A-pose, both arms angled downward and outward away from torso with BOTH HANDS COMPLETELY EMPTY and open, broad powerful shoulders supporting two distinct ferocious horned ogre heads side by side on thick necks with protruding lower tusks and glowing amber eyes, wearing a heavy spiked iron shoulder pauldron, rusted iron chain harness across bare blue muscular chest, thick studded leather war-belt with skull buckle and tattered dark fur-trimmed loincloth, heavy iron-bound leather bracers and shin wraps, inspired by classic 1990s Dungeon Master RPG boss monster, stylized realistic dark fantasy, clean silhouette, no weapons',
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
        texture_prompt: 'Gritty dark fantasy dungeon RPG boss PBR texture, vivid mottled cobalt-blue and deep slate-blue ogre hide with pale blue belly shading, battle scars, and weathered skin pores, yellowed ivory tusks, fierce glowing amber eyes on both heads, hammered rusted dark iron shoulder pauldron and heavy iron chains with worn metallic edges, aged dark brown leather war-belt and tattered wolf-fur loincloth, medieval dungeon boss lighting',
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
        height_meters: 2.2,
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
    { key: 'idle', action_id: 0, file: 'idle.glb' },
    { key: 'combatIdle', action_id: 89, file: 'combat-idle.glb' },
    { key: 'clubSmash', action_id: 219, file: 'club-smash.glb' },
    { key: 'doubleSmash', action_id: 92, file: 'double-smash.glb' },
    { key: 'earthshakerSlam', action_id: 242, file: 'earthshaker-slam.glb' },
    { key: 'hit', action_id: 178, file: 'getting-hit.glb' },
    { key: 'dead', action_id: 8, file: 'dead.glb' },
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

  console.log('All Two-Headed Ogre GLBs downloaded successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
