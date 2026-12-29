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
const OUT_DIR = path.resolve('public/sounds/boss');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'ogre-ambient-growl.mp3',
    duration_seconds: 3.2,
    prompt_influence: 0.55,
    prompt: 'Deep muffled guttural monster ogre breathing and low menacing growl echoing faintly from behind a heavy iron dungeon gate in a stone cavern, atmospheric horror game foley, no music',
  },
  {
    file: 'boss-gate-grind.mp3',
    duration_seconds: 4.5,
    prompt_influence: 0.6,
    prompt: 'Massive heavy rusted iron portcullis dungeon gate slowly winching upward with grinding iron chains, scraping stone gears, and deep cavernous stone rumble, epic dark fantasy RPG SFX, no music',
  },
  {
    file: 'ogre-boss-roar.mp3',
    duration_seconds: 2.8,
    prompt_influence: 0.6,
    prompt: 'Terrifying massive fantasy ogre boss bellowing a ferocious guttural battle roar inside a reverberating stone dungeon chamber, deep bass chest resonance, dark RPG monster SFX, no music',
  },
  {
    file: 'boss-banner-sting.mp3',
    duration_seconds: 3.2,
    prompt_influence: 0.55,
    prompt: 'Dark Souls style ominous boss encounter orchestral sting with a single deep low brass war horn blast, booming taiko war drum impact, and dark metallic reverberant tail, gothic dark fantasy game UI stinger',
  },
  {
    file: 'boss-gate-slam.mp3',
    duration_seconds: 2.0,
    prompt_influence: 0.6,
    prompt: 'Heavy iron dungeon portcullis gate slamming violently shut into a stone floor with a deafening metallic clang, rattling iron bars, and deep stone chamber echo, dark RPG SFX, no music',
  },
  {
    file: 'boss-victory.mp3',
    duration_seconds: 4.4,
    prompt_influence: 0.55,
    prompt: 'Epic dark fantasy RPG boss defeated victory stinger, deep booming timpani drum and low resonant gong impact followed by a triumphant heroic French horn and brass chord swell with faint ethereal choir and warm cathedral reverb tail, Dark Souls and classic dungeon crawler boss felled fanfare',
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
      prompt_influence: spec.prompt_influence ?? 0.5,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs error for ${spec.file}: ${res.status} ${errText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  console.log(`[ok]   ${spec.file} (${buf.length} bytes)`);
}

for (const spec of SOUNDS) {
  await generateOne(spec);
}
console.log('Done generating boss gate sounds.');
