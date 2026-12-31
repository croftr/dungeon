#!/usr/bin/env node
/**
 * Generate Goblin Warrior sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/goblin-warrior/.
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
const OUT_DIR = path.resolve('public/monsters/goblin-warrior');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'slash-attack.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.65,
    prompt: 'Immediate fierce aggressive goblin attack snarl paired with a heavy spiked wooden war club whooshing swiftly through air into a brutal crunching wood and iron smash impact, dark fantasy RPG combat SFX, no music, no silence at start',
  },
  {
    file: 'double-slash.mp3',
    duration_seconds: 0.65,
    prompt_influence: 0.65,
    prompt: 'Fast punchy heavy wooden club swing whoosh with a fierce short raspy goblin bark and solid spiked cudgel whack impact, immediate onset, dark fantasy RPG melee weapon SFX, no music',
  },
  {
    file: 'whirlwind-special.mp3',
    duration_seconds: 1.6,
    prompt_influence: 0.65,
    prompt: 'Fierce high-pitched snarling goblin battle shriek exploding into a heavy spinning spiked war club whirlwind whoosh and massive bone-crunching bash impact, dark fantasy RPG special attack SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.7,
    prompt_influence: 0.65,
    prompt: 'Sharp raspy goblin pain grunt and startled yelp combined with a metallic clank on a dented iron helmet and leather armor impact, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.8,
    prompt_influence: 0.65,
    prompt: 'Dramatic raspy goblin defeat shriek collapsing into a dying groan followed by a dented iron helmet and heavy spiked wooden club clattering onto dungeon stone floor, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.2,
    prompt_influence: 0.65,
    prompt: 'Menacing raspy goblin warrior battle snarl and wicked cackle accompanied by a heavy spiked wooden club thumping aggressively against an iron helmet, dark fantasy RPG monster SFX, no music',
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
console.log('Done generating Goblin Warrior sounds.');
