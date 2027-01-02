#!/usr/bin/env node
/**
 * Generate Eye-Tyrant (Beholder) sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/eye-tyrant/.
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
const OUT_DIR = path.resolve('public/monsters/eye-tyrant');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'beam-sleep.mp3',
    duration_seconds: 1.1,
    prompt_influence: 0.65,
    prompt: 'Immediate eerie hypnotic arcane eye beam zap, shimmering ethereal crystalline chime pulsing into a deep drowsy eldritch hum and soft psychic wave, dark fantasy RPG spell ray SFX, no music, no silence at start',
  },
  {
    file: 'beam-fear.mp3',
    duration_seconds: 1.1,
    prompt_influence: 0.65,
    prompt: 'Immediate terrifying eldritch psychic laser ray blast, dissonant ghostly shriek mixed with a sharp dark arcane energy beam pulse that rattles the mind, dark fantasy RPG monster spell SFX, no music, no silence at start',
  },
  {
    file: 'beam-lightning.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Immediate sharp crackling high-voltage arcane lightning eye beam discharge, fierce electric arc snap and booming thunderous zap impact, dark fantasy RPG monster magic SFX, no music, no silence at start',
  },
  {
    file: 'beam-slow.mp3',
    duration_seconds: 1.1,
    prompt_influence: 0.65,
    prompt: 'Immediate heavy warping time-dilation arcane eye ray, syrupy descending gravity-well drone and resonant temporal distortion pulse slowing everything down, dark fantasy RPG spell beam SFX, no music, no silence at start',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.75,
    prompt_influence: 0.65,
    prompt: 'Immediate wet fleshy eldritch aberration pain screech and startled guttural hiss paired with a heavy squelching impact against armored chitin hide, dark fantasy RPG monster hurt SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.9,
    prompt_influence: 0.65,
    prompt: 'Dramatic collapsing otherworldly aberration death wail dissolving into bubbling psychic static, popping eye stalks, and a heavy wet fleshy thud onto dungeon stone floor, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.3,
    prompt_influence: 0.65,
    prompt: 'Menacing deep guttural floating eldritch monster growl layered with unsettling whispering psychic resonance and wet snapping fanged jaws, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Eye-Tyrant sounds.');
