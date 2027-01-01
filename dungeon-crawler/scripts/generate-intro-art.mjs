import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) throw new Error('.env.local not found');
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^GEMINI_API_KEY\s*=\s*(.+)$/);
    if (m) return m[1].trim().replace(/^["']|["']$/g, '');
  }
  throw new Error('GEMINI_API_KEY not found in .env.local');
}

const API_KEY = loadApiKey();
const OUT_DIR = path.resolve('public/images/intro/heroes');
fs.mkdirSync(OUT_DIR, { recursive: true });

const STYLE_REF_PATH = path.resolve('public/images/intro/heroes/recruit_2.webp');

const MISSING_HEROES = [
  {
    id: 'recruit_3',
    refPortrait: 'public/heros/dwarf_barbarian_head.webp',
    prompt: `Using the first image as the exact character face/helmet/armor reference, and the second image strictly as the lighting, painterly oil-illustration style, and carved Gothic stone archway alcove framing reference, paint a vertical 3:4 dark-fantasy three-quarter heroic illustration of Thorek, Dwarf Warrior, standing inside a torchlit Gothic stone dungeon alcove.
Character fidelity (match the first reference portrait faithfully):
- Same stout Dwarf male face: weathered iron-and-bronze runic dwarven helmet, piercing stern eyes, thick long double-braided golden-blond beard bound with leather ties.
- Same thick russet-brown fur mantle over heavy riveted copper-bronze scale and chainmail armor engraved with dwarven runes.
- Pose & gear: sturdy battle-ready three-quarter stance gripping a heavy rune-forged dwarven battle axe in his right hand and a scarred iron-rimmed wooden round shield in his left.
- Background: recessed dark weathered Gothic stone dungeon alcove matching the second image's stone archway proportions and warm flickering torchlight, faint subterranean dust motes, bottom 15% fading naturally into deep dark shadow.
- Strictly NO text, NO borders, NO watermarks.`,
  },
  {
    id: 'recruit_5',
    refPortrait: 'public/heros/human_barbarian_head.webp',
    prompt: `Using the first image as the exact character face/warpaint/armor reference, and the second image strictly as the lighting, painterly oil-illustration style, and carved Gothic stone archway alcove framing reference, paint a vertical 3:4 dark-fantasy three-quarter heroic illustration of Korg, Human Barbarian, standing inside a torchlit Gothic stone dungeon alcove.
Character fidelity (match the first reference portrait faithfully):
- Same fierce battle-scarred Human Barbarian face: short rugged dark hair, dark tribal warpaint across brow and cheeks, intense glowing amber eyes, fierce expression, bone-fang necklace.
- Same bare tattooed muscular torso with crossed heavy leather chest harness, a rugged bone-spiked fur pauldron on his right shoulder, and subtle ember-fire warmth around him.
- Pose & gear: imposing three-quarter berserker stance gripping a massive, notched two-handed iron greataxe engraved with tribal runes across his hands/shoulder, ready to cleave.
- Background: recessed dark weathered Gothic stone dungeon alcove matching the second image's stone archway proportions and dramatic flickering brazier firelight, glowing embers, bottom 15% fading naturally into deep dark shadow.
- Strictly NO text, NO borders, NO watermarks.`,
  },
  {
    id: 'recruit_7',
    refPortrait: 'public/heros/high-elf.webp',
    prompt: `Using the first image as the exact character face/hair/armor reference, and the second image strictly as the lighting, painterly oil-illustration style, and carved Gothic stone archway alcove framing reference, paint a vertical 3:4 dark-fantasy three-quarter heroic illustration of Lumni, High Elf War Dancer, standing inside a torchlit Gothic stone dungeon alcove.
Character fidelity (match the first reference portrait faithfully):
- Same High Elf female face: long flowing silver-white hair with delicate braids and white feathers, pointed ears, glowing amber-gold eyes, intricate silver brow circlet set with a luminous cyan diamond crystal.
- Same sculpted silver-steel filigree light armor etched with glowing ice-cyan arcane runes, dark leather chest strap.
- Pose & gear: agile, poised three-quarter blade-dancer stance dual-wielding two gleaming curved silver daggers faintly traced with cyan arcane light, ready to strike.
- Background: recessed dark weathered Gothic stone dungeon alcove matching the second image's stone archway proportions, subtle cool cyan rune-light blending with warm distant amber torchlight and soft mist, bottom 15% fading naturally into deep dark shadow.
- Strictly NO text, NO borders, NO watermarks.`,
  },
];

async function imageToBase64Jpeg(filePath) {
  const buf = await sharp(filePath).jpeg({ quality: 90 }).toBuffer();
  return buf.toString('base64');
}

const MODELS = [
  'gemini-3-pro-image-preview',
  'gemini-2.5-flash-image',
];

async function generateHero(spec) {
  const outPath = path.join(OUT_DIR, `${spec.id}.webp`);
  if (fs.existsSync(outPath) && !process.argv.includes('--force')) {
    console.log(`[skip] ${spec.id}.webp already exists`);
    return;
  }

  const ref1 = await imageToBase64Jpeg(path.resolve(spec.refPortrait));
  const parts = [
    { inlineData: { mimeType: 'image/jpeg', data: ref1 } },
  ];
  if (fs.existsSync(STYLE_REF_PATH)) {
    const ref2 = await imageToBase64Jpeg(STYLE_REF_PATH);
    parts.push({ inlineData: { mimeType: 'image/jpeg', data: ref2 } });
  }
  parts.push({ text: spec.prompt });

  let lastErr = null;
  for (const model of MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${API_KEY}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: '3:4' },
          },
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`${model} HTTP ${res.status}: ${txt.slice(0, 300)}`);
      }
      const data = await res.json();
      const candidateParts = data?.candidates?.[0]?.content?.parts || [];
      const imgPart = candidateParts.find(p => p.inlineData?.data);
      if (!imgPart) {
        throw new Error(`${model} returned no image part`);
      }
      const rawBuf = Buffer.from(imgPart.inlineData.data, 'base64');
      await sharp(rawBuf)
        .resize({ width: 900, withoutEnlargement: true })
        .webp({ quality: 88 })
        .toFile(outPath);
      const stat = fs.statSync(outPath);
      console.log(`[ok]   ${spec.id}.webp via ${model} (${stat.size} bytes)`);
      return;
    } catch (err) {
      console.warn(`[warn] ${spec.id} with ${model}: ${err.message}`);
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to generate ${spec.id}`);
}

for (const spec of MISSING_HEROES) {
  await generateHero(spec);
}
console.log('Done generating missing hero paintings.');
