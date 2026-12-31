#!/usr/bin/env node
/**
 * Generate Red-Hooded Goblin Cutthroat sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/goblin-cutthroat/.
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
const OUT_DIR = path.resolve('public/monsters/goblin-cutthroat');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'slash-attack.mp3',
    duration_seconds: 0.85,
    prompt_influence: 0.65,
    prompt: 'Immediate razor-sharp curved steel scimitar blade slash whoosh paired with a vicious raspy goblin hiss and crisp metallic cut impact, dark fantasy RPG combat SFX, no music, no silence at start',
  },
  {
    file: 'double-slash.mp3',
    duration_seconds: 0.6,
    prompt_influence: 0.65,
    prompt: 'Quick wicked serrated blade swipe whoosh with a sharp high-pitched goblin snarl and snappy steel slice, immediate onset, dark fantasy RPG melee SFX, no music',
  },
  {
    file: 'venom-slash.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.65,
    prompt: 'Sinister high-pitched goblin cackle exploding into a heavy overhead rusted scimitar cleave whoosh with a sizzling toxic acid poison splash impact, dark fantasy RPG special attack SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.65,
    prompt_influence: 0.65,
    prompt: 'Sharp squeaky raspy goblin pain hiss and yelp with a muffled leather vest thud, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.7,
    prompt_influence: 0.65,
    prompt: 'Dramatic high-pitched raspy goblin death shriek collapsing into a choking wheeze followed by a jagged steel scimitar blade clattering and ringing onto dungeon stone floor, dark fantasy RPG death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.2,
    prompt_influence: 0.65,
    prompt: 'Wicked sneaky raspy goblin giggle and menacing hiss accompanied by the sharp metallic ring of a jagged curved blade being drawn for an ambush, dark fantasy RPG monster SFX, no music',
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
console.log('Done generating Goblin Cutthroat sounds.');
