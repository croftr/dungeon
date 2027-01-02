#!/usr/bin/env node
/**
 * Generate Corvid Wizard sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/corvid-wizard/.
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
const OUT_DIR = path.resolve('public/monsters/corvid-wizard');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'standard-attack.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Immediate sharp heavy gnarled wooden wizard staff swinging through air with a metallic lantern rattle and sinister echoing raven croak ending in a crisp arcane impact thud, dark fantasy RPG combat SFX, no music, no silence at start',
  },
  {
    file: 'aoe-spell.mp3',
    duration_seconds: 1.6,
    prompt_influence: 0.65,
    prompt: 'Dark eerie raven sorcerer shriek surging into a roaring arcane inferno fire blast whoosh with crackling embers and deep dark magic resonance, immediate onset, dark fantasy RPG boss spell SFX, no music',
  },
  {
    file: 'special-attack.mp3',
    duration_seconds: 1.3,
    prompt_influence: 0.65,
    prompt: 'Terrifying haunting crow screech paired with two swift slashing shadow-talon magic swipes and chilling ghostly dark wind whisper, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'flaming-floor.mp3',
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    prompt: 'Heavy wooden staff slamming hard onto dungeon stone followed immediately by an erupting wave of arcane flames igniting across the floor and a sinister raven caw, dark fantasy RPG spell SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.75,
    prompt_influence: 0.65,
    prompt: 'Sharp startled raspy raven-like sorcerer hiss and pained caw with rustling heavy feathers and muffled bone mask clack, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 2.0,
    prompt_influence: 0.65,
    prompt: 'Dramatic echoing dying raven sorcerer wail fading into a ghostly feather-burst swoosh as a crooked wooden lantern staff clatters onto stone floor, dark fantasy RPG boss death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.65,
    prompt: 'Ominous echoing dark raven caw and eerie low hooded sorcerer chuckle accompanied by a heavy cloak of feathers flaring and a glowing iron lantern staff tapping stone, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Corvid Wizard sounds.');
