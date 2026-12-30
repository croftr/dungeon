#!/usr/bin/env node
/**
 * Generate Treasure Goblin sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/treasure-goblin/.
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
const OUT_DIR = path.resolve('public/monsters/treasure-goblin');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'chink.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.6,
    prompt: 'Heavy burlap sack full of gold coins jostling and chinking rhythmically with a crisp metallic coin jingle as a small creature scurries on dungeon stone floor, RPG game SFX, no music',
  },
  {
    file: 'spotted.mp3',
    duration_seconds: 1.6,
    prompt_influence: 0.6,
    prompt: 'Startled mischievous high-pitched goblin cackle and panicked squeak followed by a quick jingle of a heavy coin bag as it bolts away, dark fantasy RPG monster SFX, no music',
  },
  {
    file: 'hit-coins.mp3',
    duration_seconds: 1.2,
    prompt_influence: 0.6,
    prompt: 'High-pitched goblin hurt yelp paired with a burst of gold coins spilling and clattering onto stone floor, crisp RPG combat SFX, no music',
  },
  {
    file: 'death-jackpot.mp3',
    duration_seconds: 2.2,
    prompt_influence: 0.6,
    prompt: 'Dramatic squeaky goblin defeat groan collapsing followed by a huge cascade of gold coins and jingling jewels pouring out of a burst treasure sack onto dungeon stone, rewarding RPG loot jackpot SFX, no music',
  },
  {
    file: 'escape.mp3',
    duration_seconds: 2.0,
    prompt_influence: 0.6,
    prompt: 'Mischievous taunting high-pitched goblin giggle followed by a swirling magical golden portal whoosh and sparkling teleport vanish poof with a final faint coin jingle, dark fantasy RPG SFX, no music',
  },
  {
    file: 'chuckle1.mp3',
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    prompt: 'Mischievous raspy high-pitched fantasy goblin snickering and chuckling wickedly to himself while a heavy sack of gold coins jingles softly as he scurries, dark fantasy RPG monster vocal SFX, no music',
  },
  {
    file: 'chuckle2.mp3',
    duration_seconds: 1.6,
    prompt_influence: 0.65,
    prompt: 'Playful cackling mischievous goblin giggling with a sneaky hee-hee-hee laugh accompanied by light metallic coin bag clinking while running on stone, dark fantasy RPG monster SFX, no music',
  },
  {
    file: 'chuckle3.mp3',
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    prompt: 'Greedy little goblin chortling and chuckling excitedly under his breath as a pouch of gold coins and jewels rattles rhythmically, dark fantasy RPG creature vocal SFX, no music',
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
      prompt_influence: spec.prompt_influence ?? 0.55,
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
console.log('Done generating Treasure Goblin sounds.');
