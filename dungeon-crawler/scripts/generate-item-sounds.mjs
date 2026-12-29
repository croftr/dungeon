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
const OUT_DIR = path.resolve('public/sounds/items');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SOUND_GROUPS = [
  {
    file: 'cloth.mp3',
    duration_seconds: 0.7,
    prompt: 'Short crisp RPG inventory sound effect of soft folded cloth robe or cloak fabric rustling and being placed in a bag, dry foley, no music',
  },
  {
    file: 'leather.mp3',
    duration_seconds: 0.7,
    prompt: 'Short crisp RPG inventory sound effect of supple leather armor or boots creaking with a soft leather pat and strap thud, dry foley, no music',
  },
  {
    file: 'metal-armour.mp3',
    duration_seconds: 0.8,
    prompt: 'Short crisp RPG inventory sound effect of heavy medieval steel plate armor and chainmail clanking and rattling briefly when set down, dry foley, no music',
  },
  {
    file: 'weapon-blade.mp3',
    duration_seconds: 0.8,
    prompt: 'Short crisp RPG inventory sound effect of a steel sword or dagger blade lightly scraping and clinking metallically when equipped, dry foley, no music',
  },
  {
    file: 'weapon-blunt.mp3',
    duration_seconds: 0.8,
    prompt: 'Short crisp RPG inventory sound effect of a heavy iron mace or warhammer being set down with a solid metallic thud, dry foley, no music',
  },
  {
    file: 'wood-bow.mp3',
    duration_seconds: 0.7,
    prompt: 'Short crisp RPG inventory sound effect of a wooden bow or wooden magic staff tapping with a hollow wood knock and slight creak, dry foley, no music',
  },
  {
    file: 'shield.mp3',
    duration_seconds: 0.8,
    prompt: 'Short crisp RPG inventory sound effect of a heavy metal-rimmed medieval shield clunking with a resonant steel and wood thud, dry foley, no music',
  },
  {
    file: 'ammo.mp3',
    duration_seconds: 0.6,
    prompt_influence: 0.65,
    prompt: 'Close-up dry foley sound of wooden arrow shafts clacking sharply together as they settle into a leather quiver, crisp wooden sticks knock with a faint metallic arrowhead clink and feather brush, single quick RPG inventory SFX, no reverb, no music',
  },
  {
    file: 'key.mp3',
    duration_seconds: 0.7,
    prompt: 'Short crisp RPG inventory sound effect of a heavy medieval iron and brass key jingling and clinking once, dry foley, no music',
  },
  {
    file: 'stone-ore.mp3',
    duration_seconds: 0.7,
    prompt: 'Short crisp RPG inventory sound effect of a dense chunk of raw iron ore or heavy stone orb clunking down solidly, dry foley, no music',
  },
  {
    file: 'organic-loot.mp3',
    duration_seconds: 0.7,
    prompt: 'Short crisp RPG inventory sound effect of a damp organic monster trophy or slime item placed down with a soft fleshy squelch and dull thud, dry foley, no music',
  },
  {
    file: 'essence.mp3',
    duration_seconds: 0.8,
    prompt: 'Short crisp RPG inventory sound effect of a glowing magical spirit essence orb being placed in a slot, delicate crystalline glass chime with a soft ethereal magical shimmer and subtle airy whoosh, clean UI SFX, no music',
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

for (const spec of SOUND_GROUPS) {
  if (onlyFile && spec.file !== onlyFile) continue;
  await generateOne(spec);
}
console.log('Done generating item sounds.');
