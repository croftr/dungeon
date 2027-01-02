#!/usr/bin/env node
/**
 * Generate Plague Zombie sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/plague-zombie/.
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
const OUT_DIR = path.resolve('public/monsters/plague-zombie');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'claw-swipe.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.65,
    prompt: 'Immediate wet guttural undead zombie snarl paired with a vicious raking claw slash through air into a tearing fleshy impact, dark fantasy RPG combat SFX, no music, no silence at start',
  },
  {
    file: 'double-combo.mp3',
    duration_seconds: 0.65,
    prompt_influence: 0.65,
    prompt: 'Fast raspy undead zombie hiss with a sharp clawed swipe whoosh and brutal wet flesh slap impact, immediate onset, dark fantasy RPG melee SFX, no music',
  },
  {
    file: 'putrid-slam.mp3',
    duration_seconds: 1.6,
    prompt_influence: 0.65,
    prompt: 'Deep horrifying guttural plague zombie roar building into a massive heavy two-handed ground slam with wet necrotic splat and cracking stone crunch, dark fantasy RPG special attack SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.7,
    prompt_influence: 0.65,
    prompt: 'Wet dull flesh impact and brittle bone crack followed by a hollow raspy undead zombie pain groan, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.8,
    prompt_influence: 0.65,
    prompt: 'Long collapsing wet guttural undead zombie death rattle fading into a heavy corpse thud and loose dry bones clattering on dungeon stone floor, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.3,
    prompt_influence: 0.65,
    prompt: 'Eerie low hollow dungeon zombie groan rising sharply into a wet raspy hungry undead snarl with faint bone creaking, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Plague Zombie sounds.');
