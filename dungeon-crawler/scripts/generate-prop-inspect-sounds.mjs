import fs from 'node:fs';
import path from 'node:path';

// Load ELEVENLABS_API_KEY from .env.local if not in process.env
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
const OUT_DIR = path.resolve('public/sounds/props');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PROP_INSPECT_SOUNDS = [
  {
    file: 'barrels-inspect.mp3',
    duration_seconds: 0.8,
    prompt_influence: 0.6,
    prompt: 'Short subtle dungeon RPG foley sound of knocking lightly on an empty hollow wooden barrel with a faint dry timber creak, crisp close-up SFX, no music',
  },
  {
    file: 'head-on-spike-inspect.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.6,
    prompt: 'Short eerie dark fantasy dungeon foley sound of a rusty iron spike lightly creaking with a subtle damp organic squelch and brief faint buzz of dungeon flies, close-up SFX, no music',
  },
  {
    file: 'slime-blob-inspect.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.6,
    prompt: 'Short wet gelatinous dungeon RPG foley sound of a quivering sac of thick toxic slime wobbling with a soft gooey squelch and two tiny viscous bubbles popping, close-up SFX, no music',
  },
  {
    file: 'rusty-cage-inspect.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.6,
    prompt: 'Short subtle dungeon RPG foley sound of corroded rusty iron cage bars gently rattling and creaking with a faint hollow metallic clink, dry close-up SFX, no music',
  },
  {
    file: 'crates-and-urns-inspect.mp3',
    duration_seconds: 0.8,
    prompt_influence: 0.6,
    prompt: 'Short subtle dungeon RPG foley sound of lightly tapping an old hollow wooden supply crate followed by a tiny dry ceramic clay urn clink, crisp close-up SFX, no music',
  },
  {
    file: 'ice-crystal-inspect.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.6,
    prompt: 'Short delicate fantasy RPG foley sound of glowing frost ice crystals gently chiming with a crisp glassy crystalline tinkle and subtle icy crackle shimmer, clean SFX, no music',
  },
  {
    file: 'fungus-pod-inspect.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.6,
    prompt: 'Short subtle underground cavern foley sound of a spongy damp giant mushroom pod gently flexing with a soft fleshy thump and quiet powdery spore puff, close-up SFX, no music',
  },
  {
    file: 'skull-totem-inspect.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.6,
    prompt: 'Short eerie crypt RPG foley sound of dry hollow skeleton bones and stacked skulls lightly clacking and rattling together once, crisp dry close-up SFX, no music',
  },
  {
    file: 'stone-urn-inspect.mp3',
    duration_seconds: 0.9,
    prompt_influence: 0.6,
    prompt: 'Short subtle crypt RPG foley sound of lightly tapping a hollow cracked ancient stone funeral urn with a dull resonant stone knock and tiny gritty pebble scrape, close-up SFX, no music',
  },
  {
    file: 'blood-brazier-inspect.mp3',
    duration_seconds: 1.1,
    prompt_influence: 0.6,
    prompt: 'Short dark fantasy dungeon foley sound of smouldering red-hot charcoal embers gently crackling and hissing inside a heavy iron brazier with a faint hot metal ping, close-up SFX, no music',
  },
  {
    file: 'torture-rack-inspect.mp3',
    duration_seconds: 1.0,
    prompt_influence: 0.6,
    prompt: 'Short grim dungeon foley sound of heavy aged timber creaking under tension with hanging iron chains softly clinking together, crisp close-up SFX, no music',
  },
  {
    file: 'cobweb-inspect.mp3',
    duration_seconds: 0.8,
    prompt_influence: 0.6,
    prompt: 'Short subtle cave foley sound of thick sticky giant spiderweb silk strands stretching taut with a faint papery rustle and soft elastic twang, crisp close-up SFX, no music',
  },
];

const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const onlyFile = onlyArg ? onlyArg.slice('--only='.length) : null;

async function generateOne(spec) {
  const outPath = path.join(OUT_DIR, spec.file);
  if (fs.existsSync(outPath) && !process.argv.includes('--force') && onlyFile !== spec.file) {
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

for (const spec of PROP_INSPECT_SOUNDS) {
  if (onlyFile && spec.file !== onlyFile) continue;
  await generateOne(spec);
}
console.log('Done generating prop inspect sounds.');
