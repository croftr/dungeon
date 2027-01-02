#!/usr/bin/env node
/**
 * Generate Blue Two-Headed Ogre boss sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/two-headed-ogre/.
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
const OUT_DIR = path.resolve('public/monsters/two-headed-ogre');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'club-smash.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.65,
    prompt: 'Immediate deep booming monstrous ogre attack grunt paired with a giant heavy spiked wooden war club whooshing swiftly through air into a bone-crushing wood and iron smash impact, dark fantasy dungeon boss combat SFX, no music, no silence at start',
  },
  {
    file: 'double-smash.mp3',
    duration_seconds: 0.85,
    prompt_influence: 0.65,
    prompt: 'Immediate fierce overlapping dual-voiced giant ogre snarl with a massive spiked timber war club swinging violently and slamming with a thunderous crunching impact, dark fantasy RPG boss melee SFX, no music, no silence at start',
  },
  {
    file: 'earthshaker-slam.mp3',
    duration_seconds: 1.8,
    prompt_influence: 0.65,
    prompt: 'Terrifying deep overlapping two-headed giant ogre battle roar exploding into a colossal overhead spiked war club slamming violently into dungeon stone floor with an earthshaking shockwave crunch and echoing debris, dark fantasy boss special attack SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.8,
    prompt_influence: 0.65,
    prompt: 'Immediate deep guttural two-voiced giant ogre pain grunt and angry growl combined with a heavy iron pauldron and thick hide impact thud, dark fantasy RPG boss combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 2.2,
    prompt_influence: 0.65,
    prompt: 'Dramatic echoing dual-voiced giant ogre defeat bellow collapsing into deep dying groans followed by a massive heavy body crashing down and a giant iron-spiked wooden club clattering onto dungeon stone, dark fantasy RPG boss death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.6,
    prompt_influence: 0.65,
    prompt: 'Bone-chilling menacing two-headed ogre war cry with two overlapping deep monstrous roars accompanied by a giant spiked wooden war club pounding heavily against dungeon stone floor, dark fantasy RPG boss aggro SFX, no music',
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
console.log('Done generating Two-Headed Ogre sounds.');
