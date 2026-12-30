#!/usr/bin/env node
/**
 * Batch-generate all 7 new dungeon critter 3D models in parallel via Meshy AI:
 *   - crypt-scarab
 *   - cave-toad
 *   - spiderling
 *   - cinder-salamander
 *   - frost-mite
 *   - dungeon-bat
 *   - mushroom-sprite
 *
 * Each critter runs preview -> refine, then attempts auto-rigging where suitable
 * (falling back cleanly to the refined textured mesh for procedural animation).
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

const CRITTERS = [
  {
    dir: 'crypt-scarab',
    rigType: null, // insects look great with fast procedural scurry
    previewPrompt: 'Full-body dark fantasy crypt scarab beetle, ornate armoured dark bronze and teal iridescent carapace, six distinct insect legs planted on ground, tiny mandibles, game-ready RPG dungeon critter, stylized realistic dark fantasy, clean geometry',
    texturePrompt: 'Iridescent dark bronze and emerald-teal metallic beetle shell with ancient carved crypt runes, dusty dark chitin legs, medieval dungeon lighting',
  },
  {
    dir: 'cave-toad',
    rigType: 'quadruped',
    height: 0.35,
    previewPrompt: 'Full-body dark fantasy cave toad standing squarely on four distinct webbed legs, plump warty damp amphibian body, big bulging amber eyes, wide mouth, game-ready RPG dungeon critter, stylized realistic dark fantasy, clean geometry',
    texturePrompt: 'Damp mossy olive-brown and muddy grey warty toad skin, glistening slimy sheen, glowing amber eyes, dark dungeon swamp lighting',
  },
  {
    dir: 'spiderling',
    rigType: null, // 8 legs -> procedural spider scurry
    previewPrompt: 'Full-body dark fantasy dungeon spiderling, small plump dark arachnid body with eight distinct thin segmented legs splayed outward on the ground, cluster of tiny crimson eyes, game-ready RPG critter, stylized realistic dark fantasy',
    texturePrompt: 'Dark charcoal-black and deep purple-brown hairy spider carapace, subtle dusty cobweb flecks, tiny glossy red eyes, dark dungeon lighting',
  },
  {
    dir: 'cinder-salamander',
    rigType: 'quadruped',
    height: 0.3,
    previewPrompt: 'Full-body dark fantasy cinder salamander lizard standing squarely on all four distinct legs in neutral quadruped pose, sleek volcanic obsidian-scaled body with glowing magma cracks along its spine and long tail, game-ready RPG critter, stylized realistic dark fantasy',
    texturePrompt: 'Charred volcanic black lizard scales with bright molten orange-gold glowing magma veins along its back and tail, glowing amber eyes, dark fantasy lighting',
  },
  {
    dir: 'frost-mite',
    rigType: null, // icy beetle -> procedural scurry
    previewPrompt: 'Full-body dark fantasy frost mite ice beetle, crystalline pale blue-white faceted carapace with tiny frost spikes on its back, six slender icy legs on the ground, game-ready RPG dungeon critter, stylized realistic dark fantasy',
    texturePrompt: 'Frosted pale ice-blue translucent crystal shell with white snow rim and cold cyan glow in the seams, dark icy legs, fantasy ice cavern lighting',
  },
  {
    dir: 'dungeon-bat',
    rigType: null, // hovering wing-flap procedural motion
    previewPrompt: 'Full-body dark fantasy dungeon bat in mid-flight with leathery wings spread wide horizontally, small furry dark brown body, pointed ears, tiny fangs, game-ready RPG critter, stylized realistic dark fantasy, clean silhouette',
    texturePrompt: 'Dark charcoal-brown furry bat body, tattered dusky charcoal leathery wings with subtle purplish membrane, tiny glowing yellow eyes, dark dungeon lighting',
  },
  {
    dir: 'mushroom-sprite',
    rigType: 'biped',
    height: 0.55,
    previewPrompt: 'Full-body dark fantasy tiny mushroom sprite creature standing upright on two stubby little legs in A-pose, oversized spotted purple-and-teal glowing mushroom cap as its head, tiny stubby arms, cute spooky little eyes under the cap, game-ready RPG dungeon critter, stylized realistic dark fantasy',
    texturePrompt: 'Spotted bioluminescent violet and teal fungal mushroom cap with creamy gills underneath, pale mossy stem body and stubby little feet, dark fantasy cave lighting',
  },
];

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

async function buildOne(spec) {
  const outDir = path.resolve('public/monsters', spec.dir);
  fs.mkdirSync(outDir, { recursive: true });
  const idlePath = path.join(outDir, 'idle.glb');
  if (fs.existsSync(idlePath) && !process.argv.includes('--force')) {
    console.log(`[skip] ${spec.dir}/idle.glb already exists`);
    return;
  }

  console.log(`[${spec.dir}] preview...`);
  const prevRes = await apiFetch('/v2/text-to-3d', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'preview',
      prompt: spec.previewPrompt,
      ai_model: 'meshy-6-lite',
      topology: 'triangle',
      target_polycount: 9000,
      should_remesh: true,
      ...(spec.rigType === 'biped' ? { pose_mode: 'a-pose' } : {}),
    }),
  });
  const previewId = prevRes.result;
  await poll(`/v2/text-to-3d/${previewId}`, `${spec.dir}:preview`);

  console.log(`[${spec.dir}] refine...`);
  const refRes = await apiFetch('/v2/text-to-3d', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'refine',
      preview_task_id: previewId,
      enable_pbr: true,
      texture_prompt: spec.texturePrompt,
    }),
  });
  const refineId = refRes.result;
  const refined = await poll(`/v2/text-to-3d/${refineId}`, `${spec.dir}:refine`);
  if (!refined.model_urls?.glb) throw new Error(`No GLB URL for ${spec.dir}`);
  await downloadFile(refined.model_urls.glb, idlePath);

  if (spec.rigType) {
    try {
      console.log(`[${spec.dir}] rigging (${spec.rigType})...`);
      const rigRes = await apiFetch('/v1/rigging', {
        method: 'POST',
        body: JSON.stringify({
          input_task_id: refineId,
          ...(spec.rigType === 'quadruped' ? { animation_type: 'quadruped' } : {}),
          height_meters: spec.height ?? 0.4,
        }),
      });
      const rigged = await poll(`/v1/rigging/${rigRes.result}`, `${spec.dir}:rig`);
      const basic = rigged.result?.basic_animations || {};
      const runUrl = basic.running_glb_url || basic.walking_glb_url;
      if (runUrl) {
        await downloadFile(runUrl, path.join(outDir, 'walking.glb'));
      }
      if (rigged.result?.rigged_character_glb_url) {
        await downloadFile(rigged.result.rigged_character_glb_url, idlePath);
      }
      console.log(`[${spec.dir}] rigged OK!`);
    } catch (err) {
      console.warn(`[${spec.dir}] rigging skipped (using procedural animation): ${err.message}`);
    }
  }
  console.log(`[${spec.dir}] DONE`);
}

const results = await Promise.allSettled(CRITTERS.map(buildOne));
let failed = 0;
for (let i = 0; i < results.length; i++) {
  if (results[i].status === 'rejected') {
    failed++;
    console.error(`[FAIL] ${CRITTERS[i].dir}:`, results[i].reason?.message || results[i].reason);
  }
}
if (failed > 0) process.exit(1);
console.log('All 7 critters generated successfully!');
