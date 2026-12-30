#!/usr/bin/env node
/**
 * Generate Dungeon Rat critter sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/rat/.
 */
import fs from 'node:fs';
import path from 'node:path';

function loadApiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) throw new Error('.env.local not found');
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^ELEVENLABS_API_KEY\s*=\s*(.+)$/);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  throw new Error('ELEVENLABS_API_KEY not found in .env.local');
}

const API_KEY = loadApiKey();
const OUT_DIR = path.resolve('public/monsters/rat');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'squeak1.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Quick high-pitched rat squeaks and tiny claws scurrying across stone dungeon floor, realistic animal critter RPG SFX, no music',
  },
  {
    file: 'squeak2.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Nervous rapid rodent chittering and sharp double rat squeak echoing slightly in a stone dungeon, crisp game SFX, no music',
  },
  {
    file: 'squeak3.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Playful scurrying dungeon rat making soft chirping squeaks and pattering paws on stone, realistic RPG foley SFX, no music',
  },
  {
    file: 'death-squeak.mp3',
    duration_seconds: 1.1,
    prompt_influence: 0.65,
    prompt: 'Sharp frantic rat dying shriek and pitiful fading squeal when struck down, crisp RPG combat critter SFX, no music',
  },
  {
    file: 'burrow.mp3',
    duration_seconds: 1.2,
    prompt_influence: 0.6,
    prompt: 'Quick frantic rat scratching and scurrying with a muffled squeak as it dives down into a small dark hole in stone floor, RPG foley SFX, no music',
  },
];

async function generateOne(spec) {
  const outPath = path.join(OUT_DIR, spec.file);
  if (fs.existsSync(outPath) && !process.argv.includes('--force')) {
    console.log(`[skip] ${spec.file} already exists`);
    return;
  }
  const res = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST',
    headers: {
      'xi-api-key': API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: spec.prompt,
      duration_seconds: spec.duration_seconds,
      prompt_influence: spec.prompt_influence ?? 0.6,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs error for ${spec.file}: ${res.status} ${errText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  console.log(`[ok]   ${spec.file} (${(buf.length / 1024).toFixed(1)} KB)`);
}

for (const spec of SOUNDS) {
  await generateOne(spec);
}
console.log('Done generating Rat sounds.');
