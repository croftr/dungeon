#!/usr/bin/env node
/**
 * Generate Ice Troll sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/ice-troll/.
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
const OUT_DIR = path.resolve('public/monsters/ice-troll');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'frost-smash.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Immediate deep guttural ice troll grunt paired with a heavy jagged glacial ice club whooshing swiftly through freezing air into a brutal crunching ice-shatter smash impact, dark fantasy RPG combat SFX, no music, no silence at start',
  },
  {
    file: 'double-combo.mp3',
    duration_seconds: 0.7,
    prompt_influence: 0.65,
    prompt: 'Fast punchy heavy frosted club swing whoosh with a low icy troll growl and crisp crystalline ice whack impact, immediate onset, dark fantasy RPG melee weapon SFX, no music',
  },
  {
    file: 'glacier-slam.mp3',
    duration_seconds: 1.8,
    prompt_influence: 0.65,
    prompt: 'Deep booming frost troll roar exploding into a massive glacial ice club ground slam with shattering crystal ice spikes, freezing blizzard wind shockwave, and crackling frost freeze burst, dark fantasy RPG AoE ice spell SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.75,
    prompt_influence: 0.65,
    prompt: 'Deep guttural frost troll pain grunt combined with crisp cracking and chipping glacial ice armor impact, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 2.0,
    prompt_influence: 0.65,
    prompt: 'Dramatic deep frost troll dying bellow collapsing heavily onto dungeon stone with shattering ice crystals, cracking glacier shards, and a heavy ice club clattering to the floor, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.65,
    prompt: 'Menacing deep icy troll battle roar accompanied by crackling permafrost, freezing wind gust, and a heavy glacial ice club slamming aggressively, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Ice Troll sounds.');
