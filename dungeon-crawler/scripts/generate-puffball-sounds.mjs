#!/usr/bin/env node
/**
 * Generate Puffball (Spore-Pod) sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/puffball/.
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
const OUT_DIR = path.resolve('public/monsters/puffball');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'spore-puff.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.65,
    prompt: 'Immediate brief pressurized organic suction pop followed by a sharp wet puff of toxic mushroom spores spraying through the air, dark fantasy RPG fungal monster attack SFX, no music, no silence at start',
  },
  {
    file: 'spore-burst.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.65,
    prompt: 'Immediate deep hollow organic fungal inhale swelling with tight leathery tension then bursting violently into a loud wet pressurized puffball explosion and lingering hissing toxic spore cloud, dark fantasy RPG monster AOE attack SFX, no music, no silence at start',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.7,
    prompt_influence: 0.65,
    prompt: 'Immediate wet spongy fleshy mushroom thwack with a damp papery squeak and small puff of escaping air, dark fantasy RPG fungal monster hurt SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    prompt: 'Wet deflating mushroom spore sac hissing out air and rupturing with soggy popping bubbles before collapsing into a damp squelchy heap on dungeon stone, dark fantasy RPG fungal monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Unsettling damp hollow fungal gurgle rising into a pressurized rattling spore-vent hiss as a giant poisonous mushroom swells defensively, dark fantasy RPG monster aggro SFX, no music',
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
      prompt_influence: spec.prompt_influence ?? 0.65,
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
console.log('Done generating Puffball sounds.');
