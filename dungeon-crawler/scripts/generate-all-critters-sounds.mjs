#!/usr/bin/env node
/**
 * Generate ElevenLabs SFX for all 7 new dungeon critters:
 *   crypt-scarab, cave-toad, spiderling, cinder-salamander,
 *   frost-mite, dungeon-bat, mushroom-sprite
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

const SPECS = [
  // 1. Crypt Scarab
  { dir: 'crypt-scarab', file: 'move1.mp3', dur: 1.0, prompt: 'Rapid clicking and chittering of an armoured scarab beetle scurrying across stone floor, crisp insect foley RPG SFX, no music' },
  { dir: 'crypt-scarab', file: 'move2.mp3', dur: 1.0, prompt: 'Metallic chitinous beetle buzzing clicks and scratching legs on dungeon stone, realistic RPG critter SFX, no music' },
  { dir: 'crypt-scarab', file: 'death.mp3', dur: 1.0, prompt: 'Sharp insectoid shriek and crisp crunchy beetle carapace pop when squashed, RPG combat critter SFX, no music' },
  { dir: 'crypt-scarab', file: 'escape.mp3', dur: 1.1, prompt: 'Fast frantic beetle scratching and burrowing down into a dusty stone crack, RPG foley SFX, no music' },

  // 2. Cave Toad
  { dir: 'cave-toad', file: 'move1.mp3', dur: 1.1, prompt: 'Deep resonant damp cave toad croaking ribbit echoing lightly in a stone dungeon, realistic animal RPG SFX, no music' },
  { dir: 'cave-toad', file: 'move2.mp3', dur: 1.1, prompt: 'Wet hopping cave frog double croak with soft damp foot slap on wet stone, RPG critter SFX, no music' },
  { dir: 'cave-toad', file: 'death.mp3', dur: 1.0, prompt: 'Startled high-pitched toad death croak squeal and wet flop, RPG critter SFX, no music' },
  { dir: 'cave-toad', file: 'escape.mp3', dur: 1.2, prompt: 'Quick wet frog hop and muddy plop disappearing down into a damp dungeon burrow hole, RPG foley SFX, no music' },

  // 3. Spiderling
  { dir: 'spiderling', file: 'move1.mp3', dur: 1.0, prompt: 'Creepy rapid high-pitched tiny spiderling chittering and skittering tiny legs on stone, dark fantasy RPG SFX, no music' },
  { dir: 'spiderling', file: 'move2.mp3', dur: 1.0, prompt: 'Nervous clicking tiny spider hissing squeaks while scurrying fast through cobwebs, RPG critter SFX, no music' },
  { dir: 'spiderling', file: 'death.mp3', dur: 1.0, prompt: 'Sharp high-pitched tiny spider dying screech and quick crunch, RPG critter SFX, no music' },
  { dir: 'spiderling', file: 'escape.mp3', dur: 1.1, prompt: 'Fast skittering spider legs darting down into a narrow stone crevice, RPG foley SFX, no music' },

  // 4. Cinder Salamander
  { dir: 'cinder-salamander', file: 'move1.mp3', dur: 1.0, prompt: 'Small fiery lizard hissing softly with tiny crackling ember sparks as it scurries on hot stone, dark fantasy RPG SFX, no music' },
  { dir: 'cinder-salamander', file: 'move2.mp3', dur: 1.0, prompt: 'Playful darting salamander chirping hiss accompanied by subtle glowing coals crackle, RPG critter SFX, no music' },
  { dir: 'cinder-salamander', file: 'death.mp3', dur: 1.1, prompt: 'Sharp sizzling lizard shriek dying out with a brief steam hiss, RPG critter SFX, no music' },
  { dir: 'cinder-salamander', file: 'escape.mp3', dur: 1.2, prompt: 'Quick fiery crackle and lizard scurrying down into a glowing magma crack in stone floor, RPG SFX, no music' },

  // 5. Frost Mite
  { dir: 'frost-mite', file: 'move1.mp3', dur: 1.0, prompt: 'Delicate crystalline ice clicking and frosty insect chittering like tiny icicles clinking on stone, fantasy RPG critter SFX, no music' },
  { dir: 'frost-mite', file: 'move2.mp3', dur: 1.0, prompt: 'High-pitched shimmering ice beetle chirping with crisp frost crackle footsteps, fantasy RPG SFX, no music' },
  { dir: 'frost-mite', file: 'death.mp3', dur: 1.0, prompt: 'Tiny sharp crystalline squeak followed by delicate ice shattering tinkles, RPG critter SFX, no music' },
  { dir: 'frost-mite', file: 'escape.mp3', dur: 1.1, prompt: 'Cold frosty whoosh and crisp ice cracking as a tiny ice beetle burrows into frost, RPG SFX, no music' },

  // 6. Dungeon Bat
  { dir: 'dungeon-bat', file: 'move1.mp3', dur: 1.1, prompt: 'High-pitched dungeon bat screeching chirps with leathery wing flaps fluttering in a stone cavern, RPG critter SFX, no music' },
  { dir: 'dungeon-bat', file: 'move2.mp3', dur: 1.1, prompt: 'Rapid bat echolocation squeaks and quick soft flapping wings overhead in a dark dungeon, RPG SFX, no music' },
  { dir: 'dungeon-bat', file: 'death.mp3', dur: 1.0, prompt: 'Sharp frantic bat dying shriek trailing downward with a soft thud, RPG critter SFX, no music' },
  { dir: 'dungeon-bat', file: 'escape.mp3', dur: 1.3, prompt: 'Startled bat squeak followed by rapid frantic leathery wing flaps swooping upward and fading into dark cavern ceiling, RPG SFX, no music' },

  // 7. Mushroom Sprite
  { dir: 'mushroom-sprite', file: 'move1.mp3', dur: 1.0, prompt: 'Funny squishy squeaky tiny mushroom creature chirping playfully with soft bouncy footsteps, fantasy RPG critter SFX, no music' },
  { dir: 'mushroom-sprite', file: 'move2.mp3', dur: 1.0, prompt: 'Cute spooky little fungal sprite giggling squeakily and waddling on damp dungeon floor, fantasy RPG SFX, no music' },
  { dir: 'mushroom-sprite', file: 'death.mp3', dur: 1.0, prompt: 'Pitiful funny squishy squeal and soft damp fungal splat, fantasy RPG critter SFX, no music' },
  { dir: 'mushroom-sprite', file: 'escape.mp3', dur: 1.1, prompt: 'Playful tiny squeak followed by a soft magical poof and gentle spore cloud pop, fantasy RPG SFX, no music' },
];

async function generateOne(spec) {
  const outDir = path.resolve('public/monsters', spec.dir);
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, spec.file);
  if (fs.existsSync(outPath) && !process.argv.includes('--force')) {
    console.log(`[skip] ${spec.dir}/${spec.file}`);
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
      duration_seconds: spec.dur,
      prompt_influence: 0.65,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs error for ${spec.dir}/${spec.file}: ${res.status} ${errText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  console.log(`[ok]   ${spec.dir}/${spec.file} (${(buf.length / 1024).toFixed(1)} KB)`);
}

// Run with concurrency 3 to stay friendly with rate limits
let idx = 0;
async function worker() {
  while (idx < SPECS.length) {
    const spec = SPECS[idx++];
    await generateOne(spec);
  }
}
await Promise.all([worker(), worker(), worker()]);
console.log('Done generating all 7 critter SFX packs!');
