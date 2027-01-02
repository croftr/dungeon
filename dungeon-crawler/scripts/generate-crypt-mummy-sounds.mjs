#!/usr/bin/env node
/**
 * Generate Crypt Mummy sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/crypt-mummy/.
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
const OUT_DIR = path.resolve('public/monsters/crypt-mummy');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'slam-attack.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.65,
    prompt: 'Immediate hollow rasping undead mummy hiss and dry linen cloth whoosh into a heavy dull bone-crushing double-fist slam impact, ancient crypt horror combat SFX, no music, no silence at start',
  },
  {
    file: 'double-strike.mp3',
    duration_seconds: 0.65,
    prompt_influence: 0.65,
    prompt: 'Fast dry rattling undead mummy swipe with fluttering tattered linen bandage whoosh and heavy dull blunt claw impact, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'plague-slam.mp3',
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    prompt: 'Deep ominous hollow undead mummy groan building into a massive heavy ground slam impact on dungeon stone with a sinister hissing burst of ancient toxic dust and cursed plague air, dark fantasy RPG special attack SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.75,
    prompt_influence: 0.65,
    prompt: 'Dry brittle hollow undead mummy pain rasp with tearing aged linen bandages and dull desiccated bone thud, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.9,
    prompt_influence: 0.65,
    prompt: 'Long eerie hollow exhaling death rattle of an ancient undead mummy collapsing backward onto dungeon stone with rustling dry linen wrappings and brittle cracking bones, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.65,
    prompt: 'Chilling low hollow reverberating undead mummy waking groan and dry raspy inhale accompanied by taut ancient linen bandages creaking and shifting in a dark tomb, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Crypt Mummy sounds.');
