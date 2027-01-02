#!/usr/bin/env node
/**
 * Generate Briar Sprite sound effects via ElevenLabs Sound Generation API.
 * Saves MP3 files into public/monsters/briar-sprite/.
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
const OUT_DIR = path.resolve('public/monsters/briar-sprite');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'thorn-slash.mp3',
    duration_seconds: 0.85,
    prompt_influence: 0.65,
    prompt: 'Immediate wicked high-pitched wooden forest imp hiss paired with a sharp thorny briar spear whipping swiftly through air into a crisp snapping wood and thorn strike impact, dark fantasy RPG combat SFX, no music, no silence at start',
  },
  {
    file: 'briar-combo.mp3',
    duration_seconds: 0.7,
    prompt_influence: 0.65,
    prompt: 'Fast aggressive double twig-and-thorn lash whoosh with a sharp chittering woodland sprite shriek and dry bramble whip crack impact, immediate onset, dark fantasy RPG melee SFX, no music',
  },
  {
    file: 'briar-cast.mp3',
    duration_seconds: 1.5,
    prompt_influence: 0.65,
    prompt: 'Eerie high-pitched fey forest spirit incantation shriek bursting into rapidly twisting creaking thorny vines, rustling dry leaves, and dark nature magic pulse, immediate onset, dark fantasy RPG spell SFX, no music',
  },
  {
    file: 'getting-hit.mp3',
    duration_seconds: 0.7,
    prompt_influence: 0.65,
    prompt: 'Sharp brittle wood cracking and snapping dry twigs paired with a high-pitched pained woodland sprite squeal and rustling leaves, immediate onset, dark fantasy RPG combat SFX, no music',
  },
  {
    file: 'death.mp3',
    duration_seconds: 1.7,
    prompt_influence: 0.65,
    prompt: 'Withered high-pitched forest sprite death screech fading into a dry crackling collapse of snapping twigs, shattering brambles, and scattered dead leaves falling onto dungeon stone floor, dark fantasy RPG monster death SFX, no music',
  },
  {
    file: 'aggro.mp3',
    duration_seconds: 1.1,
    prompt_influence: 0.65,
    prompt: 'Sinister fluttering insectoid leaf-wings buzzing quickly followed by a wicked chittering wooden forest imp hiss and rustling thorny briars, dark fantasy RPG monster aggro SFX, no music',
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
console.log('Done generating Briar Sprite sounds.');
