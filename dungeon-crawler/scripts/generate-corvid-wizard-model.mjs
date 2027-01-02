#!/usr/bin/env node
/**
 * Generate the animated Corvid Wizard (Crow Wizard replacement) via Meshy AI:
 *   1. Text-to-3D Preview (gaunt towering cloaked corvid sorcerer, empty hands A-pose)
 *   2. Text-to-3D Refine (PBR textures: glossy indigo-black feathers, bone beak mask)
 *   3. Auto-Rigging (/v1/rigging) -> rigged model + walking.glb (height 2.05m)
 *   4. Animations (/v1/animations):
 *        - idle (0: Idle)
 *        - combat-idle (89: Combat Idel)
 *        - standard-attack (219: Right-hand Sword Slash - staff strike)
 *        - aoe-spell (125: Charged Spell Cast - Inferno Blast)
 *        - special-attack (92: Double Combo Attack - Shadow Talon)
 *        - cure-spell (129: Mage Soell Cast - Restoration)
 *        - flaming-floor (127: Charged Ground Slam - Flaming Floor)
 *        - getting-hit (178: Hit Reaction)
 *        - dead (8: Dead)
 *
 * Outputs raw GLBs into public/monsters/corvid-wizard/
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
const OUT_DIR = path.resolve('public/monsters/corvid-wizard');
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
    console.log(`[corvid-wizard:${label}] status=${task.status} progress=${pct}%`);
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

  // 1. Preview (empty hands in A-pose; crooked lantern staff attached via handWeapon)
  if (!state.previewId) {
    console.log('1/4 Creating Corvid Wizard preview task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'preview',
        prompt: 'Full-body dark fantasy corvid wizard sorcerer standing upright on two distinct legs in clean A-pose, gaunt towering slender humanoid figure wrapped in a layered mantle and high-collared cloak of glossy indigo-black raven feathers over tattered midnight robes split at the legs for clean walking, wearing a weathered curved pale bone plague-crow beak mask with sunken glowing amber eyes and a hood of dark plumage, bony taloned leather-wrapped forearms with BOTH HANDS COMPLETELY EMPTY and extended cleanly outward away from the torso, rune-etched brass talismans and small bone fetishes hanging from a worn leather sash, dark taloned boots clearly separated on the ground, game-ready RPG boss monster, stylized realistic dark fantasy, crisp silhouette',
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
    console.log('2/4 Creating Corvid Wizard refine task...');
    const res = await apiFetch('/v2/text-to-3d', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'refine',
        preview_task_id: state.previewId,
        enable_pbr: true,
        texture_prompt: 'Gritty dark fantasy dungeon RPG PBR texture, iridescent glossy indigo-black raven feathers with deep midnight-blue sheen layered across shoulders and cloak, aged cracked ivory bone beak mask with soot staining and faint glowing ember-amber eyes, tattered charcoal-violet woven wool sorcerer robes with tarnished bronze arcane trim, weathered dark leather gloves and belts with bone charms, atmospheric dungeon lighting',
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
    console.log('3/4 Creating Corvid Wizard rigging task...');
    const res = await apiFetch('/v1/rigging', {
      method: 'POST',
      body: JSON.stringify({
        input_task_id: state.refineId,
        height_meters: 2.05,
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
    { key: 'standardAttack', action_id: 219, file: 'standard-attack.glb' },
    { key: 'aoeSpell', action_id: 125, file: 'aoe-spell.glb' },
    { key: 'specialAttack', action_id: 92, file: 'special-attack.glb' },
    { key: 'cureSpell', action_id: 129, file: 'cure-spell.glb' },
    { key: 'flamingFloor', action_id: 127, file: 'flaming-floor.glb' },
    { key: 'hit', action_id: 178, file: 'getting-hit.glb' },
    { key: 'dead', action_id: 8, file: 'dead.glb' },
  ];

  state.animIds = state.animIds || {};
  for (const spec of animSpecs) {
    if (!state.animIds[spec.key]) {
      console.log(`4/4 Creating Corvid Wizard animation: ${spec.key} (action_id=${spec.action_id})...`);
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

  console.log('All Corvid Wizard GLBs downloaded successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
