#!/usr/bin/env node
/**
 * Meshy AI Text-to-3D CLI helper for Dungeon Crawler.
 * Reads MESHY_API_KEY from .env.local (or process.env).
 *
 * Usage:
 *   node scripts/meshy-generate.mjs --balance
 *   node scripts/meshy-generate.mjs --prompt "weathered wooden dungeon barrels cluster" --out public/items/props/barrels.glb
 */
import fs from 'fs';
import path from 'path';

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

const API_BASE = 'https://api.meshy.ai/openapi';

async function apiFetch(key, endpoint, opts = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${key}`,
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

async function pollTask(key, taskId, label) {
  for (;;) {
    const task = await apiFetch(key, `/v2/text-to-3d/${taskId}`);
    const pct = task.progress ?? 0;
    console.log(`[${label}] status=${task.status} progress=${pct}%`);
    if (task.status === 'SUCCEEDED') return task;
    if (task.status === 'FAILED' || task.status === 'EXPIRED' || task.status === 'CANCELED') {
      throw new Error(`Meshy ${label} task ${taskId} ended with status=${task.status}: ${JSON.stringify(task.task_error || task)}`);
    }
    await new Promise(r => setTimeout(r, 5000));
  }
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx !== -1 ? args[idx + 1] : null;
  };
  const key = loadApiKey();

  if (args.includes('--balance')) {
    const bal = await apiFetch(key, '/v1/balance');
    console.log('Meshy API OK! Balance:', JSON.stringify(bal));
    return;
  }

  const prompt = getArg('--prompt');
  const outPath = getArg('--out');
  const texturePrompt = getArg('--texture-prompt') || prompt;
  const aiModel = getArg('--model') || 'meshy-6-lite';
  const targetPolycount = Number(getArg('--polycount') || 15000);

  if (!prompt || !outPath) {
    console.error('Usage: node scripts/meshy-generate.mjs --prompt "..." --out public/items/props/foo.glb');
    process.exit(1);
  }

  console.log(`Creating preview task (${aiModel}, polycount=${targetPolycount})...`);
  const previewCreate = await apiFetch(key, '/v2/text-to-3d', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'preview',
      prompt,
      ai_model: aiModel,
      topology: 'triangle',
      target_polycount: targetPolycount,
      should_remesh: true,
    }),
  });
  const previewId = previewCreate.result;
  console.log('Preview task ID:', previewId);
  await pollTask(key, previewId, 'preview');

  console.log('Creating refine (textured) task...');
  const refineCreate = await apiFetch(key, '/v2/text-to-3d', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'refine',
      preview_task_id: previewId,
      enable_pbr: true,
      texture_prompt: texturePrompt,
    }),
  });
  const refineId = refineCreate.result;
  console.log('Refine task ID:', refineId);
  const refined = await pollTask(key, refineId, 'refine');

  const glbUrl = refined.model_urls?.glb;
  if (!glbUrl) throw new Error('No GLB URL returned in refined task: ' + JSON.stringify(refined.model_urls));

  console.log('Downloading GLB...');
  const dl = await fetch(glbUrl);
  if (!dl.ok) throw new Error(`Failed to download GLB (${dl.status})`);
  const buf = Buffer.from(await dl.arrayBuffer());
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  console.log(`Saved ${outPath} (${(buf.length / 1024).toFixed(1)} KB)`);
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
