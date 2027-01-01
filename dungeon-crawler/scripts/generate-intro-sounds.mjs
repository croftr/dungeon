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
const OUT_DIR = path.resolve('public/sounds/intro');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUNDS = [
  {
    file: 'gate-ambience.mp3',
    duration_seconds: 15.0,
    prompt_influence: 0.55,
    prompt: 'Seamless dark fantasy subterranean dungeon entrance atmosphere, soft eerie cavern wind sighing through mossy stone corridors, warm crackling iron wall torches and braziers, occasional distant echoing water droplets in a deep stone vault, brooding nostalgic dungeon crawler ambience, no voices, no music',
  },
  {
    file: 'gate-open.mp3',
    duration_seconds: 2.6,
    prompt_influence: 0.6,
    prompt: 'Heavy ancient iron-bound oak dungeon gate unlatching with a solid metallic bolt clunk and slowly groaning open across damp stone flagstones with deep cavernous stone reverb, classic dark fantasy RPG menu transition SFX, no music',
  },
  {
    file: 'stone-hover.mp3',
    duration_seconds: 0.5,
    prompt_influence: 0.6,
    prompt: 'Very subtle crisp tactile carved stone and aged iron click tick, clean muted medieval RPG UI hover sound, brief and refined, no reverb tail, no music',
  },
  {
    file: 'hero-inspect.mp3',
    duration_seconds: 0.8,
    prompt_influence: 0.55,
    prompt: 'Crisp medieval leather parchment page turn combined with a soft low stone click inside a torchlit chamber, classic RPG character sheet selection foley, subtle and atmospheric, no music',
  },
  {
    file: 'hero-recruit.mp3',
    duration_seconds: 1.4,
    prompt_influence: 0.55,
    prompt: 'Heroic medieval armored gauntlet and steel blade locking into place with a warm resonant low bronze bell harmonic shimmer, classic dark fantasy RPG party member recruited confirmation SFX, no voices',
  },
  {
    file: 'hero-dismiss.mp3',
    duration_seconds: 0.8,
    prompt_influence: 0.55,
    prompt: 'Muted heavy wooden latch unfastening with a soft low leather and stone thud, medieval dark fantasy RPG party member dismissed UI sound, brief and tactile, no music',
  },
  {
    file: 'party-descent.mp3',
    duration_seconds: 3.4,
    prompt_influence: 0.55,
    prompt: 'Atmospheric dark fantasy RPG dungeon descent stinger, deep ominous low war horn and distant resonant iron gong strike paired with heavy stone portcullis grinding open into reverberant subterranean darkness, Legend of Grimrock and Dungeon Master inspired, epic and nostalgic',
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
console.log('Done generating intro sounds.');
