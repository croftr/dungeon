#!/usr/bin/env node
/**
 * Generate Crow Familiar sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/crow-familiar/.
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
const OUT_DIR = path.resolve('public/monsters/crow-familiar');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'attack1.mp3',
    duration_seconds: 0.75,
    prompt_influence: 0.65,
    prompt: 'Immediate sharp raspy crow familiar screech with a swift razor-claw talon slash whoosh and quick feather rustle, dark fantasy RPG monster combat SFX, no music, no silence at start',
  },
  {
    file: 'attack2.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.65,
    prompt: 'Fast aggressive double talon claw swipe whoosh paired with frantic wicked crow cawing and shadowy magic crackle, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'attack3.mp3',
    duration_seconds: 0.95,
    prompt_influence: 0.65,
    prompt: 'Fierce lunging crow shriek with rapid flapping wings and a sharp pouncing talon strike impact, immediate onset, dark fantasy RPG monster attack SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.65,
    prompt_influence: 0.65,
    prompt: 'Short startled pained crow squawk and frantic fluttering feathers with a light bone-mask tap, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.65,
    prompt: 'Dying raspy crow familiar shriek dissolving into a dark shadowy puff of scattering feathers and a faint hollow bone clatter on stone, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Sinister cackling crow familiar double-caw with rustling dark feathers and tiny arcane brass bell jingle, immediate onset, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Crow Familiar sounds.');
